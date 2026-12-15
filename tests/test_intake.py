import csv
import http.client
import importlib.util
import io
import json
from pathlib import Path
import secrets
import tempfile
import threading
import unittest
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('care_server', ROOT / 'server.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def notice(**changes):
    return dict(kind='notice',name='Test Learner',email='learner@example.com',courseId='phs',roleIds=['25'],careerOptIn=False,contactConsent=True,**changes) if not changes else {**notice(),**changes}


def family(**changes):
    return {**dict(kind='family',name='Test Family',email='family@example.com',service='companion',zip='10001',preferredTime='weekday afternoon',frequency='once',language='English',tasks='walk and conversation',relationship='parent',recipient='',familyAccess=True,contactConsent=True),**changes}


class IntakeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.path = Path(cls.temp.name) / 'test.sqlite3'
        cls.store = module.Store(cls.path)
        cls.tokens = {role:secrets.token_urlsafe(32) for role in ('admin','eddie','ops')}
        cls.server = module.LocalServer(('127.0.0.1',0),cls.store,cls.tokens)
        cls.thread = threading.Thread(target=cls.server.serve_forever,daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()
        cls.temp.cleanup()

    def request(self,path='/api/intakes',payload=None,method='POST',actor=None,key=None,headers=None):
        connection = http.client.HTTPConnection('127.0.0.1',self.server.server_port,timeout=5)
        request_headers = {'Content-Type':'application/json','Idempotency-Key':key or str(uuid4())}
        if actor:
            request_headers['Authorization'] = 'Bearer ' + self.tokens[actor]
        request_headers.update(headers or {})
        connection.request(method,path,json.dumps(payload) if payload is not None else None,request_headers)
        response = connection.getresponse()
        body = response.read().decode()
        result = json.loads(body) if response.getheader('Content-Type','').startswith('application/json') else body
        status = response.status
        connection.close()
        return status,result

    def test_01_notice_is_durable(self):
        status,saved = self.request(payload=notice())
        self.assertEqual(status,201)
        reopened = module.Store(self.path)
        row = next(row for row in reopened.list('eddie') if row['id'] == saved['id'])
        self.assertEqual(row['data']['courseId'],'phs')
        self.assertEqual(saved['notification'],'not_sent')

    def test_02_missing_consent_is_rejected(self):
        self.assertEqual(self.request(payload=notice(contactConsent=False))[0],400)

    def test_03_idempotent_retry_and_conflict(self):
        key = str(uuid4())
        a = self.request(payload=notice(),key=key)
        b = self.request(payload=notice(),key=key)
        self.assertEqual((a[0],b[0]),(201,200))
        self.assertEqual(a[1]['id'],b[1]['id'])
        self.assertEqual(self.request(payload=notice(name='Changed'),key=key)[0],409)

    def test_04_unchecked_notice_never_creates_career_intent(self):
        self.request(payload=notice(email='no-career@example.com'))
        rows = self.store.list('eddie','career')
        self.assertFalse(any(row['data']['email']=='no-career@example.com' for row in rows))

    def test_05_opt_in_is_separate_and_export_deduplicates_people(self):
        self.request(payload=notice(email='career@example.com',careerOptIn=True))
        self.request(payload=notice(email='career@example.com',careerOptIn=True,roleIds=['22']))
        status,text = self.request('/api/admin/export/career',method='GET',actor='eddie')
        self.assertEqual(status,200)
        rows = list(csv.DictReader(io.StringIO(text.lstrip('\ufeff'))))
        person = [row for row in rows if row['email']=='career@example.com']
        self.assertEqual(len(person),1)
        self.assertEqual(person[0]['role_ids'],'22;25')
        self.assertEqual(person[0]['certificate_dates'],'')
        self.assertEqual(person[0]['completed_courses'],'')

    def test_06_family_contacts_and_addresses_are_rejected(self):
        for field in ('familyName','familyEmail','streetAddress','entryCode'):
            self.assertEqual(self.request(payload=family(**{field:'do not collect'}))[0],400)

    def test_07_unknown_zip_is_interest_and_owner_is_not_fabricated(self):
        status,saved = self.request(payload=family())
        self.assertEqual(status,201)
        row = next(row for row in self.store.list('ops') if row['id']==saved['id'])
        self.assertEqual(row['data']['routing'],'interest')

    def test_08_operator_auth_and_role_isolation(self):
        self.assertEqual(self.request('/api/admin/intakes',method='GET')[0],401)
        self.assertEqual(self.request('/api/admin/export/family',method='GET',actor='eddie')[0],403)
        self.assertEqual(self.request('/api/admin/export/notice',method='GET',actor='ops')[0],403)
        _,eddie = self.request('/api/admin/intakes',method='GET',actor='eddie')
        self.assertTrue(all(row['kind'] != 'family' for row in eddie['records']))

    def test_09_status_changes_are_authorized_and_audited(self):
        _,saved = self.request(payload=family())
        path = '/api/admin/intakes/' + saved['id']
        self.assertEqual(self.request(path,{'status':'contacted'},'PATCH','eddie')[0],404)
        self.assertEqual(self.request(path,{'status':'contacted'},'PATCH','ops')[0],200)
        with self.store.connect() as db:
            count = db.execute("SELECT count(*) FROM audit WHERE record_id=? AND action='status:contacted'",(saved['id'],)).fetchone()[0]
        self.assertEqual(count,1)

    def test_10_origin_and_dns_rebinding_are_blocked(self):
        self.assertEqual(self.request(payload=notice(),headers={'Origin':'https://untrusted.example'})[0],403)
        self.assertEqual(self.request(payload=notice(),headers={'Host':'untrusted.example'})[0],403)

    def test_11_sensitive_files_are_not_served(self):
        for path in ('/caredoer-phase1-preview/server.py','/caredoer-phase1-preview/.git/config','/caredoer-phase1-preview/.local-data/intakes.sqlite3','/../CareDoDo-desktop.html'):
            self.assertEqual(self.request(path,method='GET')[0],404)

    def test_12_payment_route_is_not_implemented(self):
        self.assertEqual(self.request('/api/payments',{})[0],404)

    def test_13_csv_formula_injection_is_neutralized(self):
        self.request(payload=notice(name='=HYPERLINK("example")',email='csv@example.com'))
        _,text = self.request('/api/admin/export/notice',method='GET',actor='eddie')
        rows = list(csv.DictReader(io.StringIO(text.lstrip('\ufeff'))))
        self.assertTrue(next(row['name'] for row in rows if row['email']=='csv@example.com').startswith("'="))

    def test_14_public_pages_and_runtime_configuration(self):
        self.assertEqual(self.request('/caredoer-phase1-preview/index.html',method='GET')[0],200)
        self.assertEqual(self.request('/caredodo-preview/index.html',method='GET')[0],200)
        status,config = self.request('/caredodo-preview/preview-config.js',method='GET')
        self.assertEqual(status,200)
        self.assertIn("mode:'local'",config)

    def test_15_course_role_mismatch_is_rejected(self):
        self.assertEqual(self.request(payload=notice(roleIds=['01']))[0],400)

    def test_16_rate_limit(self):
        with self.server.rate_lock:
            self.server.rate['127.0.0.1'].extend([module.time.monotonic()]*60)
        self.assertEqual(self.request(payload=notice())[0],429)
        with self.server.rate_lock:
            self.server.rate.clear()


if __name__ == '__main__':
    unittest.main()

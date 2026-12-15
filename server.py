#!/usr/bin/env python3
"""Loopback-only integration harness. Not a production intake/payment service."""
import argparse
import csv
import hashlib
import hmac
import io
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import threading
import time
from collections import defaultdict, deque
from contextlib import contextmanager
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit
from uuid import uuid4

ROOT = Path(__file__).resolve().parent.parent
ROLE_IDS = {'01','02','03','04','18','19','20','21','22','23','24','25','26','38','42','43','44','45'}
COURSE_ROLES = {
    'pediatric': {'18','19','20','21','22','23','24','25','26','38'},
    'adult': {'01','02','03','04','38'}, 'phs': {'22','23','24','25','26'},
    'ec': {'01','02','03','04'}, 'babysitter': {'19','20'}, 'pet': {'42','43','44','45'},
}
MIME = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
        '.css':'text/css; charset=utf-8', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
        '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp',
        '.woff2':'font/woff2', '.woff':'font/woff', '.md':'text/plain; charset=utf-8'}


def utcnow():
    return datetime.now(timezone.utc).isoformat()


def normalize(payload):
    if not isinstance(payload, dict):
        raise ValueError('Expected a JSON object.')
    kind = payload.get('kind')
    shared = {'kind', 'name', 'email', 'contactConsent'}
    fields = {
        'notice': shared | {'courseId','roleIds','careerOptIn'},
        'career': shared | {'courseId','roleIds','careerOptIn'},
        'family': shared | {'service','zip','preferredTime','frequency','language','tasks','relationship','recipient','familyAccess'},
    }
    if kind not in fields or set(payload) - fields[kind]:
        raise ValueError('Unsupported kind or fields. Do not send addresses or authorized contact details.')
    if payload.get('contactConsent') is not True:
        raise ValueError('Contact consent is required.')
    value = {'kind': kind, 'contactConsent': True}

    def text(name, maximum, required=True):
        item = payload.get(name, '')
        if not isinstance(item, str) or len(item) > maximum or '\x00' in item:
            raise ValueError(f'Invalid {name}.')
        item = item.strip()
        if required and not item:
            raise ValueError(f'{name} is required.')
        value[name] = item
        return item

    text('name', 80)
    email = text('email', 160).lower()
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
        raise ValueError('Invalid email.')
    value['email'] = email
    if kind in {'notice', 'career'}:
        course = text('courseId', 30, False)
        if (kind == 'notice' and course not in {'phs','ec','babysitter'}) or (course and course not in COURSE_ROLES):
            raise ValueError('This course is not available for notices.')
        role_ids = payload.get('roleIds', [])
        if not isinstance(role_ids, list) or len(role_ids) > 18 or any(not isinstance(role, str) or role not in ROLE_IDS for role in role_ids):
            raise ValueError('Invalid role IDs.')
        if course and any(role not in COURSE_ROLES[course] for role in role_ids):
            raise ValueError('Role does not correspond to this course.')
        value['roleIds'] = sorted(set(role_ids))
        opt_in = payload.get('careerOptIn', False)
        if not isinstance(opt_in, bool) or (kind == 'career' and (not opt_in or not role_ids)):
            raise ValueError('Career intent requires voluntary consent and a selected role.')
        if opt_in and not role_ids:
            raise ValueError('Select a role for voluntary career intent.')
        value['careerOptIn'] = opt_in
    else:
        if text('service', 30) not in {'companion','assist','home'}:
            raise ValueError('Only the three phase-one services accept test requests.')
        if not re.fullmatch(r'[0-9]{5}', text('zip', 5)):
            raise ValueError('A five-digit ZIP is required.')
        text('preferredTime', 160)
        if text('frequency', 30) not in {'discuss','once','regular','ongoing'}:
            raise ValueError('Invalid frequency.')
        text('language', 100)
        text('tasks', 1500)
        if text('relationship', 30) not in {'self','parent','family','authorized'}:
            raise ValueError('Invalid relationship.')
        text('recipient', 80, False)
        if not isinstance(payload.get('familyAccess', False), bool):
            raise ValueError('Invalid family access preference.')
        value['familyAccess'] = payload.get('familyAccess', False)
        # No verified coverage has been supplied: the server never opens matching.
        value['routing'] = 'interest'
    return value


class Store:
    def __init__(self, path):
        self.path = str(path)
        Path(path).parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        with self.connect() as db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS intakes (
                  id TEXT PRIMARY KEY, kind TEXT NOT NULL, owner TEXT NOT NULL,
                  status TEXT NOT NULL, data TEXT NOT NULL, created TEXT NOT NULL,
                  updated TEXT NOT NULL, request_key TEXT UNIQUE, fingerprint TEXT);
                CREATE TABLE IF NOT EXISTS audit (
                  id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL,
                  record_id TEXT NOT NULL, created TEXT NOT NULL);
            ''')
        os.chmod(self.path, 0o600)

    @contextmanager
    def connect(self):
        connection = sqlite3.connect(self.path, timeout=5)
        connection.row_factory = sqlite3.Row
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def insert(self, payload, key):
        value = normalize(payload)
        data = json.dumps(value, ensure_ascii=False, sort_keys=True)
        fingerprint = hashlib.sha256(data.encode()).hexdigest()
        with self.connect() as db:
            db.execute('BEGIN IMMEDIATE')
            prior = db.execute('SELECT id, fingerprint FROM intakes WHERE request_key=?', (key,)).fetchone()
            if prior:
                if prior['fingerprint'] != fingerprint:
                    raise FileExistsError('This submission key already has different content. Reopen the form to start a new submission.')
                return prior['id'], True
            record_id, now = str(uuid4()), utcnow()
            owner = 'ops' if value['kind'] == 'family' else 'eddie'
            db.execute('INSERT INTO intakes VALUES (?,?,?,?,?,?,?,?,?)',
                       (record_id, value['kind'], owner, 'new', data, now, now, key, fingerprint))
            db.execute('INSERT INTO audit(actor,action,record_id,created) VALUES(?,?,?,?)', ('public-local-test','create',record_id,now))
            if value['kind'] == 'notice' and value['careerOptIn']:
                career = {key: value[key] for key in ('name','email','contactConsent','courseId','roleIds','careerOptIn')}
                career['kind'] = 'career'
                child_id = str(uuid4())
                db.execute('INSERT INTO intakes VALUES (?,?,?,?,?,?,?,?,?)',
                           (child_id,'career','eddie','new',json.dumps(career,ensure_ascii=False),now,now,None,None))
                db.execute('INSERT INTO audit(actor,action,record_id,created) VALUES(?,?,?,?)', ('public-local-test','career-consent',child_id,now))
            return record_id, False

    def list(self, actor, kind=None):
        with self.connect() as db:
            where, args = [], []
            if actor != 'admin':
                where.append('owner=?')
                args.append(actor)
            if kind:
                where.append('kind=?')
                args.append(kind)
            query = 'SELECT id,kind,owner,status,data,created,updated FROM intakes'
            if where:
                query += ' WHERE ' + ' AND '.join(where)
            rows = db.execute(query + ' ORDER BY created DESC LIMIT 500', args).fetchall()
            return [{**dict(row), 'data': json.loads(row['data'])} for row in rows]

    def update(self, actor, record_id, status):
        if status not in {'new','contacted','closed'}:
            raise ValueError('Invalid follow-up status.')
        with self.connect() as db:
            row = db.execute('SELECT owner FROM intakes WHERE id=?', (record_id,)).fetchone()
            if not row or actor not in {'admin',row['owner']}:
                raise LookupError('Record not found.')
            now = utcnow()
            db.execute('UPDATE intakes SET status=?,updated=? WHERE id=?', (status,now,record_id))
            db.execute('INSERT INTO audit(actor,action,record_id,created) VALUES(?,?,?,?)', (actor,'status:'+status,record_id,now))

    def export(self, actor, kind):
        records = self.list(actor, kind)
        if kind == 'career':
            people = {}
            for row in records:
                data = row['data']
                person = people.setdefault(data['email'], {'name':data['name'], 'roles':set(), 'courses':set(), 'created':row['created']})
                person['roles'].update(data['roleIds'])
                if data['courseId']:
                    person['courses'].add(data['courseId'])
            rows = [['name','email','role_ids','course_interest_ids','completed_courses','certificate_dates','career_opt_in','latest_consent_at']]
            rows += [[p['name'],email,';'.join(sorted(p['roles'])),';'.join(sorted(p['courses'])),'','','yes',p['created']] for email,p in people.items()]
        elif kind == 'notice':
            rows = [['id','name','email','course_id','role_ids','status','created_at','notification_state']]
            rows += [[r['id'],r['data']['name'],r['data']['email'],r['data']['courseId'],';'.join(r['data']['roleIds']),r['status'],r['created'],'not_sent_local_test'] for r in records]
        elif kind == 'family':
            rows = [['id','zip','service','tasks','preferred_time','frequency','language','contact_name','email','relationship','family_access_preference','routing','owner_queue','status','created_at']]
            rows += [[r['id'],r['data']['zip'],r['data']['service'],r['data']['tasks'],r['data']['preferredTime'],r['data']['frequency'],r['data']['language'],r['data']['name'],r['data']['email'],r['data']['relationship'],r['data']['familyAccess'],'interest','ops_demo_unassigned',r['status'],r['created']] for r in records]
        else:
            raise ValueError('Invalid export kind.')
        output = io.StringIO(newline='')
        writer = csv.writer(output)
        for row in rows:
            writer.writerow([("'" + str(cell)) if re.match(r'^\s*[=+@-]|^[\t\r\n]',str(cell)) else str(cell) for cell in row])
        with self.connect() as db:
            db.execute('INSERT INTO audit(actor,action,record_id,created) VALUES(?,?,?,?)', (actor,'export:'+kind,'',utcnow()))
        return '\ufeff' + output.getvalue()


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, store, tokens=None):
        if address[0] != '127.0.0.1':
            raise ValueError('This test server may only bind to 127.0.0.1.')
        self.store = store
        self.tokens = {role:token for role,token in (tokens or {}).items() if isinstance(token,str) and len(token) >= 32}
        self.rate = defaultdict(deque)
        self.rate_lock = threading.Lock()
        super().__init__(address, Handler)


class Handler(BaseHTTPRequestHandler):
    server_version = 'CareLocalTest'

    def setup(self):
        super().setup()
        self.connection.settimeout(5)

    def log_message(self, *_):
        pass  # Avoid emails, tokens and request bodies in terminal logs.

    def reply(self, status, data, mime='application/json; charset=utf-8'):
        body = json.dumps(data,ensure_ascii=False).encode() if isinstance(data,dict) else data.encode() if isinstance(data,str) else data
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(body)

    def allowed(self):
        host = self.headers.get('Host','')
        port = self.server.server_port
        if host not in {f'127.0.0.1:{port}',f'localhost:{port}'}:
            self.reply(403,{'error':'Untrusted Host.'})
            return False
        origin = self.headers.get('Origin')
        if (origin and origin != f'http://{host}') or self.headers.get('Sec-Fetch-Site') == 'cross-site':
            self.reply(403,{'error':'Cross-origin requests are blocked.'})
            return False
        return True

    def actor(self):
        supplied = self.headers.get('Authorization','').removeprefix('Bearer ')
        for role,token in self.server.tokens.items():
            if hmac.compare_digest(supplied,token):
                return role
        self.reply(401,{'error':'A configured operator token is required.'})
        return None

    def read_json(self):
        if self.headers.get('Content-Type','').split(';')[0] != 'application/json':
            raise ValueError('Content-Type must be application/json.')
        length = int(self.headers.get('Content-Length','0'))
        if not 0 < length <= 16384 or self.headers.get('Transfer-Encoding'):
            raise ValueError('Invalid body size.')
        return json.loads(self.rfile.read(length))

    def do_GET(self):
        if not self.allowed():
            return
        path = urlsplit(self.path).path
        if path == '/api/health':
            self.reply(200,{'mode':'local-test','productionReady':False,'emailEnabled':False})
        elif path in {'/api/admin/intakes','/api/admin/export/notice','/api/admin/export/career','/api/admin/export/family'}:
            actor = self.actor()
            if not actor:
                return
            if path == '/api/admin/intakes':
                self.reply(200,{'records':self.server.store.list(actor),'limit':500})
            else:
                kind = path.rsplit('/',1)[1]
                if actor != 'admin' and (('ops' if kind == 'family' else 'eddie') != actor):
                    self.reply(403,{'error':'This export is outside your role.'})
                    return
                self.reply(200,self.server.store.export(actor,kind),'text/csv; charset=utf-8')
        elif path.endswith('/preview-config.js') and path.split('/')[1] in {'caredoer-phase1-preview','caredodo-preview'}:
            self.reply(200,"window.CARE_INTAKE_CONFIG = Object.freeze({mode:'local',endpoint:'/api/intakes'});",'text/javascript; charset=utf-8')
        else:
            path = '/caredoer-phase1-preview/index.html' if path == '/' else path
            target = (ROOT / unquote(path).lstrip('/')).resolve()
            allowed_roots = [(ROOT / name).resolve() for name in ('caredoer-phase1-preview','caredodo-preview')]
            if not any(target.is_relative_to(root) for root in allowed_roots) or any(part.startswith('.') for part in target.relative_to(ROOT).parts) or target.suffix not in MIME or not target.is_file():
                self.reply(404,{'error':'Not found.'})
                return
            self.reply(200,target.read_bytes(),MIME[target.suffix])

    def do_POST(self):
        if not self.allowed():
            return
        if urlsplit(self.path).path != '/api/intakes':
            self.reply(404,{'error':'Not found.'})
            return
        with self.server.rate_lock:
            attempts = self.server.rate[self.client_address[0]]
            now = time.monotonic()
            while attempts and attempts[0] < now - 60:
                attempts.popleft()
            if len(attempts) >= 60:
                self.reply(429,{'error':'Too many submissions. Retry later.'})
                return
            attempts.append(now)
        try:
            key = self.headers.get('Idempotency-Key','')
            if not re.fullmatch(r'[A-Za-z0-9-]{16,100}',key):
                raise ValueError('A valid submission key is required.')
            record_id, duplicate = self.server.store.insert(self.read_json(),key)
            self.reply(200 if duplicate else 201,{'id':record_id,'duplicate':duplicate,'delivery':'local_test_only','notification':'not_sent'})
        except FileExistsError as error:
            self.reply(409,{'error':str(error)})
        except (ValueError,TypeError,UnicodeError) as error:
            self.reply(400,{'error':str(error)})
        except sqlite3.Error:
            self.reply(503,{'error':'Storage unavailable. Keep the form and retry.'})

    def do_PATCH(self):
        if not self.allowed():
            return
        path = urlsplit(self.path).path
        if not re.fullmatch(r'/api/admin/intakes/[a-f0-9-]{36}',path):
            self.reply(404,{'error':'Not found.'})
            return
        actor = self.actor()
        if not actor:
            return
        try:
            body = self.read_json()
            if not isinstance(body,dict) or set(body) != {'status'}:
                raise ValueError('Only a follow-up status may be changed.')
            self.server.store.update(actor,path.rsplit('/',1)[1],body['status'])
            self.reply(200,{'updated':True})
        except (ValueError,TypeError) as error:
            self.reply(400,{'error':str(error)})
        except LookupError:
            self.reply(404,{'error':'Record not found.'})
        except sqlite3.Error:
            self.reply(503,{'error':'Storage unavailable. Retry later.'})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,default=8770)
    parser.add_argument('--db',type=Path,default=Path(__file__).parent / '.local-data' / 'intakes.sqlite3')
    parser.add_argument('--demo-access',action='store_true',help='Create local-only operator tokens in .local-data/demo-access.json (never served or packaged).')
    args = parser.parse_args()
    os.umask(0o077)
    tokens = {role:os.environ.get('CARE_'+role.upper()+'_TOKEN','') for role in ('admin','eddie','ops')}
    if args.demo_access:
        tokens = {role:token or secrets.token_urlsafe(32) for role,token in tokens.items()}
        access_path = Path(__file__).parent / '.local-data' / 'demo-access.json'
        access_path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        access_path.write_text(json.dumps(tokens,indent=2))
        os.chmod(access_path,0o600)
        print(f'Operator access file (local only): {access_path}',flush=True)
    service = LocalServer(('127.0.0.1',args.port),Store(args.db),tokens)
    print(f'Local test only: http://127.0.0.1:{service.server_port}/',flush=True)
    print('No email, payment, production coverage or real operator delivery. Use sample data.',flush=True)
    try:
        service.serve_forever()
    except KeyboardInterrupt:
        service.server_close()

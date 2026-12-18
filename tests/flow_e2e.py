"""Isolated CareDoDo regression test. Requires local Supabase + Mailpit, never cloud credentials."""
import html
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from tempfile import TemporaryDirectory
from threading import Thread
import shutil
from pathlib import Path
import re
import secrets
import subprocess
import time
from urllib.request import urlopen

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / 'caredodo'
BASE = 'http://127.0.0.1:8789'
API = 'http://127.0.0.1:56321'
MAIL = 'http://127.0.0.1:56324/api/v1'
DB = 'supabase_db_caredodo-e2e'
KEY = os.environ['LOCAL_ANON_KEY']
RUN = secrets.token_hex(6)
PASSWORD = secrets.token_urlsafe(22) + 'Aa1!'
FAMILY = f'family-{RUN}@example.com'
OPS = f'ops-{RUN}@example.com'


def fixture(folder):
    # Serve an isolated copy. Do not read or overwrite the developer's cloud configuration.
    for file in WEB.iterdir():
        if file.suffix in ('.css', '.js') and not file.name.startswith('config.local'):
            shutil.copy(file, folder)
    (folder / 'assets').symlink_to(WEB / 'assets', target_is_directory=True)
    body = (WEB / 'index.html').read_text().replace("connect-src 'self'", "connect-src 'self' " + API)
    (folder / 'index.html').write_text(body)
    config = dict(mode='production', supabaseUrl=API, supabaseAnonKey=KEY)
    (folder / 'config.local.js').write_text('window.CAREDODO_RUNTIME_CONFIG=' + json.dumps(config))

    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    return ThreadingHTTPServer(('127.0.0.1', 8789), partial(Handler, directory=str(folder)))


def confirm(email, skip=None):
    for _ in range(40):
        messages = json.load(urlopen(MAIL + '/messages', timeout=5))['messages']
        hit = next((m for m in messages if m['To'][0]['Address'] == email and m['ID'] != skip), None)
        if hit:
            mail = json.load(urlopen(MAIL + '/message/' + hit['ID'], timeout=5))
            link = html.unescape(re.search(r'href="([^"]+verify[^"]+)"', mail['HTML'])[1])
            assert link.startswith(API + '/auth/v1/verify')
            return link
        time.sleep(.25)
    raise AssertionError('No confirmation in local test inbox')


def register(page, email):
    page.goto(BASE + '/#/zh/account')
    page.fill('#login-email', email)
    page.fill('#login-password', PASSWORD)
    page.click('[name=create]')
    page.click('[value=password]')
    expect(page.locator('#login-result')).to_contain_text('验证邮件')
    page.goto(confirm(email))
    expect(page.locator('#my-requests')).to_be_visible()
    assert page.url.endswith('#/zh/account')
    assert 'access_token' not in page.url
    page.click('#sign-out')
    expect(page.locator('#login-email')).to_be_visible()


def login(page, email):
    page.fill('#login-email', email)
    page.fill('#login-password', PASSWORD)
    page.click('[value=password]')
    expect(page.locator('#my-requests')).to_be_visible()


def intake(page, guest=False):
    page.goto(BASE + '/#/zh/plans')
    page.click('.plan-grid a[href$="plan=plus"]')
    expect(page.locator('#plan')).to_have_value('plus')
    page.select_option('#service', 'companion')
    page.fill('#request-zip', '10002-1234')
    page.fill('#contact-email', 'guest@example.com' if guest else FAMILY)
    page.fill('#contact-phone', '202-555-0124')
    page.fill('#preferred-language', '中文')
    page.fill('#tasks', ('guest-' if guest else 'family-') + RUN)
    if guest:
        page.set_viewport_size({'width': 390, 'height': 844})
        page.click('#menu-toggle')
        page.click('#primary-nav a[aria-current=page]')
        expect(page.locator('#menu-toggle')).to_have_attribute('aria-expanded', 'false')
        expect(page.locator('#tasks')).to_have_value('guest-' + RUN)
        page.click('#language-switch')
        expect(page.locator('html')).to_have_attribute('lang', 'en')
        expect(page.locator('#plan')).to_have_value('plus')
        expect(page.locator('#tasks')).to_have_value('guest-' + RUN)
        page.click('#language-switch')
        expect(page.locator('html')).to_have_attribute('lang', 'zh-CN')
        expect(page.locator('#request-zip')).to_have_value('10002-1234')
        expect(page.locator('#contact-phone')).to_have_value('202-555-0124')
    page.check('[name=demoAcknowledged]')
    page.click('#demo-form [type=submit]')
    expect(page.locator('#form-result')).to_contain_text('需求已提交')
    expect(page.locator('#form-result')).to_contain_text('Plus')
    expect(page.locator('#demo-form [type=submit]')).to_be_hidden()
    expect(page.locator('#contact-email')).to_have_value('')
    expect(page.locator('[name=demoAcknowledged]')).not_to_be_checked()


def flow(browser):
    def tab():
        page = browser.new_context().new_page()
        page.set_default_timeout(15000)
        page.on('pageerror', lambda err: print('page error', str(err)[:140]))
        page.on('response', lambda r: print('HTTP', r.status, r.url.split('?')[0].split('#')[0])
                if r.status >= 400 else None)
        return page

    family, ops, guest = tab(), tab(), tab()
    # Verify a rate-limited email request cannot appear as a successful sign-in.
    family.goto(BASE + '/#/zh/account')
    family.fill('#login-email', FAMILY)
    family.route(API + '/auth/v1/otp**', lambda route: route.fulfill(
        status=429, json={'code': 'over_email_send_rate_limit', 'message': 'Email rate limit exceeded'}))
    family.click('[value=magic]')
    expect(family.locator('#login-result')).to_contain_text('发送受限')
    family.unroute(API + '/auth/v1/otp**')
    family.reload()
    print('PASS email rate-limit feedback')
    register(family, FAMILY)
    login(family, FAMILY)
    family.click('.profile-settings summary')
    family.fill('[name=display_name]', 'Test Family')
    family.click('#profile-form [type=submit]')
    expect(family.locator('#profile-result')).to_contain_text('已保存')
    family.fill('[name=display_name]', 'Unsaved name')
    family.click('.refresh-requests')
    expect(family.locator('[name=display_name]')).to_have_value('Unsaved name')
    intake(family)
    receipt_id = family.locator('#form-result .receipt-reference b').inner_text()
    family.click('#form-result a')
    expect(family.locator('h1')).to_have_text('Test Family')
    expect(family.locator('#account-production')).to_contain_text('10002 · 已提交')
    expect(family.locator('#admin-view')).to_have_count(0)
    family.click('#my-requests summary')
    expect(family.locator('#my-requests .request-detail')).to_contain_text('咨询计划 · Plus')
    reference = family.locator('#my-requests .request-meta').inner_text().split()[-1]
    assert reference == receipt_id
    assert reference.startswith('#') and len(reference) == 9
    print('PASS confirmed signup, logout, password login, profile, linked intake and history')
    guest.goto(BASE + '/#/zh')
    guest.fill('#zip', '95014')
    guest.click('.service-shortcuts a[href*="service=assist"]')
    expect(guest.locator('#service')).to_have_value('assist')
    expect(guest.locator('#request-zip')).to_have_value('95014')
    assert '95014' not in guest.url
    expect(guest.locator('#demo-form a[href$="/privacy"]').first).to_have_attribute('target','_blank')
    guest.goto(BASE + '/#/zh')
    for zipcode in ['94301', '10002']:
        guest.fill('#zip', zipcode)
        guest.click('#zip-form button[type=submit]')
        expect(guest.locator('h1')).to_contain_text(zipcode)
        expect(guest.locator('#production-zip-result a')).to_be_visible()
        assert zipcode not in guest.url
    guest.click('#production-zip-result a')
    expect(guest.locator('#request-zip')).to_have_value('10002')
    print('PASS repeated ZIP lookup and private form prefill')
    guest.goto(BASE + '/#/zh/cities')
    guest.fill('#city-search', '94306')
    guest.click('[data-city=palo-alto] .text-link')
    guest.click('.service-card a[href$="/home"].text-link')
    guest.click('.consult-aside a[href*="/request"]')
    expect(guest.locator('#service')).to_have_value('home')
    expect(guest.locator('#request-zip')).to_have_value('94306')
    assert '94306' not in guest.url
    guest.goto(BASE + '/#/zh/cities')
    guest.fill('#city-search', '99999')
    guest.click('#city-empty a')
    expect(guest.locator('#request-zip')).to_have_value('99999')
    print('PASS city search, service handoff and unlisted ZIP')
    intake(guest, True)
    expect(guest.locator('#form-result')).to_contain_text('访客')
    guest.click('#language-switch')
    expect(guest.locator('#form-result')).to_contain_text('Guest')
    guest.click('#form-result button')
    expect(guest.locator('#plan')).to_have_value('')
    expect(guest.locator('#service')).to_have_value('')
    expect(guest.locator('.reply-reminder')).to_be_visible()
    register(ops, OPS)
    login(ops, OPS)
    expect(ops.locator('#account-production')).to_contain_text('尚无已提交')
    expect(ops.locator('#admin-view')).to_have_count(0)
    ops.click('#sign-out')
    print('PASS guest intake and second household isolation')
    # This role change runs only in the named local disposable database.
    sql = ("update public.profiles set role='staff' where id=(select id from auth.users "
           f"where email='{OPS}') returning id")
    change = subprocess.check_output(['docker', 'exec', DB, 'psql', '-U', 'postgres',
                                      '-v', 'ON_ERROR_STOP=1', '-Atc', sql], text=True)
    assert 'UPDATE 1' in change
    login(ops, OPS)
    queue = ops.locator('#admin-view')
    expect(queue.locator('summary')).to_have_count(2)
    expect(queue).not_to_contain_text('guest-' + RUN)
    queue.locator('[data-status=closed]').click()
    expect(queue).to_contain_text('暂无匹配')
    queue.locator('[type=reset]').click()
    expect(queue.locator('summary')).to_have_count(2)
    queue.locator('[name=zip]').fill('94301')
    queue.locator('.inbox-filters [type=submit]').click()
    expect(queue).to_contain_text('暂无匹配')
    queue.locator('[type=reset]').click()
    expect(queue.locator('summary')).to_have_count(2)
    queue.locator('summary').first.click()
    expect(queue).to_contain_text('guest-' + RUN)
    queue.locator('[name=reference]').fill(reference)
    queue.locator('.inbox-filters [type=submit]').click()
    expect(queue.locator('summary')).to_have_count(1)
    expect(queue.locator('summary')).to_contain_text(reference)
    queue.locator('summary').last.click()
    row = queue.locator('.request-detail').filter(has_text='family-' + RUN)
    expect(row).to_contain_text('202-555-0124')
    expect(row).to_contain_text('中文')
    expect(row).to_contain_text('咨询计划 · Plus')
    expect(row.locator('a[href^="tel:"]')).to_have_attribute('href','tel:2025550124')
    expect(row.locator('a[href^="mailto:"]')).to_be_visible()
    note = 'Internal only <b>follow up</b> ' + RUN
    row.locator('.note-editor textarea').fill('   ')
    expect(row.locator('.note-editor button')).to_be_disabled()
    row.locator('.note-editor textarea').fill(note)
    row.locator('.note-editor button').click()
    expect(row.locator('.staff-entry')).to_contain_text(note)
    expect(row.locator('.staff-entry b')).to_have_count(0)
    expect(row.locator('.progress-event')).to_have_count(1)
    expect(row.locator('select')).to_have_value('new')
    print('PASS selected plan, receipt, request ID lookup and contact actions')
    expect(queue).not_to_contain_text('guest-' + RUN)
    print('PASS filters, reset, scoped request details and language switch')
    stale = ops.context.new_page()
    stale.goto(BASE + '/#/zh/account')
    stale.locator('#admin-view summary').last.click()
    old = stale.locator('#admin-view .request-detail').filter(has_text='family-' + RUN)
    expect(old.locator('select')).to_be_visible()
    expect(old.locator('.staff-entry')).to_contain_text(note)
    steps = 1
    for status, label in [('reviewing', '审核中'), ('contacted', '已联系'), ('closed', '已关闭')]:
        row.locator('select').select_option(status)
        row.locator('.admin-request button').click()
        expect(row.locator('[role=status]')).to_contain_text('已保存 · ' + label)
        steps += 1
        expect(row.locator('.progress-event')).to_have_count(steps)
        expect(row.locator('.progress-event').first).to_contain_text(label)
        if status == 'reviewing':
            old.locator('select').select_option('closed')
            old.locator('.admin-request button').click()
            expect(old.locator('[role=status]')).to_contain_text('未确认更新')
            old.locator('.save-feedback button').click()
            expect(old.locator('select')).to_have_value('reviewing')
        family.reload()
        expect(family.locator('#account-production')).to_contain_text('10002 · ' + label)
        expect(family.locator('#account-production li')).to_have_count(1)
        family.click('#my-requests summary')
        expect(family.locator('.progress-event')).to_have_count(steps)
        expect(family.locator('.progress-event').first).to_contain_text(label)
        expect(family.locator('.private-notes')).to_have_count(0)
        expect(family.locator('#my-requests')).not_to_contain_text(note)
    print('PASS signed-in receipt, private staff notes, family and staff timelines')
    print('PASS staff follow-up, concurrent edit rejected, household saw each saved status')
    ops.reload()
    ops.locator('#admin-view summary').last.click()
    expect(row.locator('select')).to_have_value('closed')
    ops.click('#sign-out')
    expect(ops.locator('#login-email')).to_be_visible()
    expect(stale.locator('#login-email')).to_be_visible()
    draft = family.context.new_page()
    draft.goto(BASE + '/#/zh/request')
    expect(draft.locator('.intake-context')).to_contain_text('已登录')
    draft.fill('#contact-phone', '202-555-0198')
    draft.fill('#tasks', 'private draft')
    family.click('#sign-out')
    expect(draft.locator('#contact-phone')).to_have_value('')
    expect(draft.locator('#tasks')).to_have_value('')
    expect(draft.locator('#form-demo-note')).to_contain_text('已清空表单')
    draft.close()
    expect(family.locator('#login-email')).to_be_visible()
    family.reload()
    expect(family.locator('#login-email')).to_be_visible()
    print('PASS persisted close, sign-out and private view removal across tabs')
    old_id = next(m['ID'] for m in json.load(urlopen(MAIL + '/messages', timeout=5))['messages']
                  if m['To'][0]['Address'] == FAMILY)
    family.fill('#login-email', FAMILY)
    family.click('[value=magic]')
    expect(family.locator('#login-result')).to_contain_text('查收邮件')
    family.goto(confirm(FAMILY, old_id))
    expect(family.locator('#account-production')).to_contain_text('10002 · 已关闭')
    print('PASS magic-link login and request history')
    # Add enough owner records to exercise the real PostgREST range and count.
    multiple = ("insert into public.intake_requests (user_id,zip,service,consent,consent_version) "
                f"select id,'94301','home',true,'e2e' from auth.users,generate_series(1,9) where email='{FAMILY}'")
    subprocess.run(['docker','exec',DB,'psql','-U','postgres','-v','ON_ERROR_STOP=1','-c',multiple],check=True)
    family.click('#my-requests .refresh-requests')
    expect(family.locator('#my-requests summary')).to_have_count(8)
    family.click('#my-requests [data-step="1"]')
    expect(family.locator('#my-requests summary')).to_have_count(2)
    expect(family.locator('#my-requests')).to_contain_text('10002 · 已关闭')
    print('PASS household pagination and stable ordering')


if __name__ == '__main__':
    with TemporaryDirectory() as tmp, fixture(Path(tmp)) as server, sync_playwright() as p:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with p.chromium.launch() as browser:
                flow(browser)
        finally:
            server.shutdown()

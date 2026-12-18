const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const { validateConfig } = require(path.join(root, 'caredodo/preview-config.js'));
const { normalizeZip, lookupSampleZip } = require(path.join(root, 'caredodo/backend.js'));
const dataContext = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(path.join(root, 'caredodo/data.js'), 'utf8'), dataContext);
const data = dataContext.window.CAREDODO_DATA;

test('ZIP lookup normalizes whitespace and ZIP+4, and finds a sample ZIP', () => {
  assert.equal(normalizeZip(' 94301-1234 '), '94301');
  const hit = lookupSampleZip(' 94301-1234 ', data);
  assert.equal(hit.empty, false);
  assert.equal(hit.city.id, 'palo-alto');
});

test('ZIP lookup returns a clear empty result for an unknown ZIP', () => {
  const result = lookupSampleZip('10002', data);
  assert.equal(result.empty, true);
  assert.equal(result.city, null);
});

test('production config without URL/key falls back to preview', () => {
  const result = validateConfig({ mode: 'production', SUPABASE_URL: '', SUPABASE_ANON_KEY: '' });
  assert.equal(result.mode, 'preview');
  assert.match(result.warning, /Falling back/);
});

test('production config rejects a service_role JWT', () => {
  const token = `x.${Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')}.y`;
  const result = validateConfig({ mode: 'production', SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: token });
  assert.equal(result.mode, 'preview');
});

test('production config accepts a Supabase publishable key', () => {
  const result = validateConfig({
    mode: 'production',
    SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_test-token'
  });
  assert.equal(result.mode, 'production');
});

test('production config rejects a Supabase secret key', () => {
  const result = validateConfig({ mode: 'production', SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'sb_secret_not-allowed' });
  assert.equal(result.mode, 'preview');
});

test('production config accepts a legacy anon JWT', () => {
  const token = `x.${Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url')}.y`;
  const result = validateConfig({ mode: 'production', SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: token });
  assert.equal(result.mode, 'production');
});

test('committed config default remains preview and local override is gitignored', () => {
  const config = fs.readFileSync(path.join(root, 'caredodo/preview-config.js'), 'utf8');
  assert.match(config, /installRuntime\(\{ mode: 'preview', SUPABASE_URL: '', SUPABASE_ANON_KEY: '' \}\)/);
  assert.doesNotThrow(() => execFileSync('git', ['check-ignore', '-q', 'caredodo/config.local.js'], { cwd: root }));
});

test('local override is gated to loopback hosts and validated through the shared validator', () => {
  const source = fs.readFileSync(path.join(root, 'caredodo/preview-config.js'), 'utf8');
  const candidate = { mode: 'production', SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_test-token' };
  const localWindow = { location: { hostname: 'localhost' } };
  vm.runInContext(source, vm.createContext({ window: localWindow, URL }));
  assert.equal(localWindow.CAREDODO_CONFIG.applyLocalConfig(candidate).mode, 'production');

  const publicWindow = { location: { hostname: 'example.com' } };
  vm.runInContext(source, vm.createContext({ window: publicWindow, URL }));
  assert.equal(publicWindow.CAREDODO_CONFIG.applyLocalConfig(candidate).mode, 'preview');
});

test('migration keeps RLS and intake safeguards, with no service_role JWT in CareDoDo', () => {
  const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261216000000_init.sql'), 'utf8');
  for (const table of ['profiles', 'intake_requests', 'service_areas']) {
    assert.match(migration, new RegExp(`alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security`, 'i'));
  }
  assert.match(migration, /consent\s*=\s*true/i);
  assert.match(migration, /status\s*=\s*'new'/i);

  const filesUnder = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(file) : [file];
  });
  const jwt = /eyJ[A-Za-z0-9_-]*\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g;
  for (const file of filesUnder(path.join(root, 'caredodo'))) {
    const content = fs.readFileSync(file, 'utf8');
    for (const match of content.matchAll(jwt)) {
      const payload = Buffer.from(match[1], 'base64url').toString('utf8');
      assert.doesNotMatch(payload, /"role"\s*:\s*"service_role"/i, `${file} contains a service_role JWT`);
    }
  }
});

test('preview mode sends nothing and does not call fetch or Supabase', async () => {
  let fetchCalls = 0;
  const window = { location: { hostname: 'example.com' }, console };
  const context = vm.createContext({ window, fetch: async () => { fetchCalls++; throw new Error('must not send'); } });
  vm.runInContext(fs.readFileSync(path.join(root, 'caredodo/preview-config.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'caredodo/intake-client.js'), 'utf8'), context);
  const result = await window.CareIntake.submit({ consent: true }, 'test');
  assert.equal(result.mode, 'preview');
  assert.equal(fetchCalls, 0);
  assert.equal(window.CAREDODO_RUNTIME_CONFIG.mode, 'preview');
});

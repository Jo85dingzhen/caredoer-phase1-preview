const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
async function main() {
  let calls = 0;
  const window = { location: { hostname:'example.com' } };
  const context = vm.createContext({window,fetch:async () => { calls++; return {ok:true,json:async () => ({id:'test'})}; }});
  vm.runInContext(fs.readFileSync(path.join(root,'preview-config.js'),'utf8'),context);
  vm.runInContext(fs.readFileSync(path.join(root,'intake-client.js'),'utf8'),context);
  await window.CareIntake.submit({},'test');
  assert.equal(calls,0,'Static preview must not send data.');
  window.CARE_INTAKE_CONFIG = {mode:'local',endpoint:'/api/intakes'};
  await window.CareIntake.submit({},'test');
  assert.equal(calls,0,'Local mode must not enable on a public hostname.');
  window.location.hostname='127.0.0.1';
  assert.equal((await window.CareIntake.submit({},'test')).mode,'local');
  assert.equal(calls,1);
  context.fetch=async () => ({ok:false,json:async () => ({error:'Storage unavailable'})});
  await assert.rejects(() => window.CareIntake.submit({},'test'),/Storage unavailable/);
  const dataContext = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root,'data.js'),'utf8'),dataContext);
  const data = vm.runInContext('({roles,courses,courseFacts,priorityScenarios})',dataContext);
  assert.match(data.courseFacts.pediatric.next,/2026\/12\/02/);
  assert.match(data.courseFacts.pediatric.price,/\$115/);
  assert.equal(data.courses.phs.links,undefined);
  assert.equal(data.courses.babysitter.links,undefined);
  for(const id of ['20','01','25']) assert.ok(data.priorityScenarios[id]);
  for(const [id,facts] of Object.entries(data.courseFacts)) {
    for(const key of ['roleIds','hours','price','provider','credential','refund','next']) assert.ok(facts[key],`${id}.${key}`);
  }
  assert.ok(data.roles.find(role => role.id==='20').courses.includes('babysitter'));
  console.log('PASS: static submission disabled; loopback gating; server errors surfaced; confirmed course facts; PHS/Babysitter payment gates; three scenario mappings.');
}
main().catch(error => { console.error(error); process.exitCode=1; });

const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {setupAppUpdates}=require('../src/main/updater');
function fixture(){
  const engine=new EventEmitter(),events=[],calls=[];
  let busy=false;
  engine.quitAndInstall=(...args)=>calls.push(args);
  const u=setupAppUpdates(()=>{},()=>busy,s=>events.push(s),engine,()=>calls.push('saved'));
  return {engine,u,events,calls,busy:v=>busy=v};
}
const version='0.5.4';
test('single check, progress, verified download, no installation during lesson',async()=>{
  const {engine,u,events,calls,busy}=fixture();
  let done,checks=0;
  engine.checkForUpdates=async()=>{
    checks++;
    engine.emit('update-available',{version});
    return {downloadPromise:new Promise(resolve=>{done=resolve})};
  };
  const pending=u.check();await u.check();
  assert.equal(checks,1);
  assert.deepEqual(events.map(t=>t.phase),['checking','available']);
  engine.emit('download-progress',{percent:67.8});
  assert.equal(u.snapshot().percent,67);
  engine.emit('download-progress',{percent:100});
  assert.equal(u.snapshot().percent,99);
  u.install();assert.equal(calls.length,0);
  busy(true);engine.emit('update-downloaded',{version});done();await pending;
  assert.equal(u.snapshot().phase,'ready');
  u.install();u.maybeInstall(5000);assert.deepEqual(calls,[]);
  busy(false);u.install();u.install();u.maybeInstall(601);
  assert.deepEqual(calls,['saved',[true,true]]);
  assert.equal(u.snapshot().phase,'installing');
});
test('offline and failed transfer can be retried, sensitive details stay out of status',async()=>{
  const {engine,u}=fixture();
  engine.checkForUpdates=async()=>{throw Error('net::ERR_NAME_NOT_RESOLVED https://secret')};
  await u.check();assert.equal(u.snapshot().phase,'error');assert.doesNotMatch(u.snapshot().message,/secret/);
  engine.checkForUpdates=async()=>{engine.emit('update-available',{version});return {downloadPromise:Promise.reject(Error('checksum mismatch'))}};
  await u.check();assert.match(u.snapshot().message,/целостности/);
  engine.checkForUpdates=async()=>{engine.emit('update-not-available',{});return {isUpdateAvailable:false}};
  await u.check();assert.equal(u.snapshot().phase,'current');
});
test('automatic install after idle threshold only, errors allow another check',async()=>{
  const {engine,u,calls}=fixture();
  engine.checkForUpdates=async()=>{engine.emit('update-downloaded',{version});return {}};
  await u.check();u.maybeInstall(600);assert.equal(calls.length,0);
  engine.quitAndInstall=()=>{throw Error('EACCES')};
  u.maybeInstall(601);assert.equal(u.snapshot().phase,'error');
  await u.check();assert.equal(u.snapshot().phase,'ready');
});

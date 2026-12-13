const {Automation}=require('../src/main/automation');
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const day=86400000;
function setup(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'oshibkin-test-'));
  let now=new Date(2026,0,1,12).getTime(),sent=0;
  const vault={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()};
  const open=()=>new Automation(dir,vault,()=>now,async()=>{sent++;});
  const a=open();
  a.configure({key:'fake-secret',enabled:true,limit:50});
  return {a,open,advance:n=>now+=n*day,sent:()=>sent};
}
test('schedule, restart, no parallel duplicates, no backlog burst',async()=>{
  const {a,open,advance}=setup(),jobs=[];
  const run=async name=>jobs.push(name);
  await a.tick(run);assert.equal(jobs.length,0);
  advance(7);await Promise.all([a.tick(run),a.tick(run)]);
  advance(7);await open().tick(run);
  advance(90);await open().tick(run);
  assert.deepEqual(jobs,['weekly','weekly','batch','weekly','batch']);
});
test('budget applies before sending and survives restarts, removal and rollover',async()=>{
  const {a,open,advance,sent}=setup();
  const send=x=>x.client().request('test',{body:'{}'});
  a.configure({enabled:true,limit:2});
  await send(a);
  let b=open();assert.throws(()=>send(b),/лимит/);
  assert.equal(b.client().key,'fake-secret');
  assert.ok(!JSON.stringify(b.info()).includes('fake-secret'));
  b.configure({remove:true});
  assert.ok(!b.info().saved);
  b.configure({key:'another',enabled:true,limit:2});
  assert.throws(()=>send(b),/лимит/);
  advance(32);await send(b);assert.equal(sent(),2);
  b.configure({enabled:true,limit:0});
  advance(31);assert.throws(()=>send(b),/лимит/);
});
test('failed job retries after a day and pauses when disabled',async()=>{
  const {a,advance}=setup();
  let tries=0;
  const fail=async()=>{tries++;throw Error('untrusted');};
  advance(7);await a.tick(fail);await a.tick(fail);
  assert.equal(tries,1);advance(1);await a.tick(fail);assert.equal(tries,2);
  a.configure({enabled:false,limit:50});advance(30);await a.tick(fail);assert.equal(tries,2);
});
test('25 attempts and byte cap',async()=>{
  const {a,sent}=setup();
  const {request}=a.client();
  assert.throws(()=>request('test',{body:'я'.repeat(25000)}));
  for(let i=0;i<25;i++)await request('test',{body:'{}'});
  assert.throws(()=>request('test',{body:'{}'}));assert.equal(sent(),25);
});
test('manual cycle charges both requests and preserves dates, retries and disabled state',async()=>{
  const {a,advance,open}=setup();
  advance(7);
  await a.tick(async()=>{throw Error('offline')});
  a.configure({enabled:false,limit:4});
  const jobs=structuredClone(a.info().jobs);
  const run=async(name,get)=>{
    const {key,request}=get();
    assert.equal(key,'fake-secret');
    await request('test',{body:'{}'});
    return name;
  };
  const pending=a.tick(run,true);
  await assert.rejects(a.tick(run,true),/уже/);
  assert.deepEqual(await pending,{weekly:'weekly',batch:'batch',calls:2});
  const limited=await a.tick(run,true);
  assert.equal(limited.calls,0);assert.match(limited.batch,/лимит/);
  assert.deepEqual(open().info().jobs,jobs);
  assert.equal(open().info().enabled,false);
  a.configure({remove:true});
  await assert.rejects(a.tick(run,true),/ключ/);
});

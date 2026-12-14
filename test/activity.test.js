const test=require('node:test');
const assert=require('node:assert/strict');
const {Activity}=require('../src/main/activity');
const AD=require('../src/core/adaptive');
function setup(){
 let t=0;
 const clock=new Activity(()=>t);
 return {clock,tick(seconds){while(seconds--){t+=1000;clock.read()}},gap(){t+=86400000;clock.read()}};
}
test('long first wait, multiple pauses and frozen results',()=>{
 const {clock:c,tick}=setup();
 tick(600);assert.equal(c.read(),0);
 c.input();tick(80);assert.equal(c.read(),45000);
 c.input();tick(90);c.input();tick(30);
 const expected={seconds:120,waitSeconds:600,idleSeconds:80};
 assert.deepEqual(c.finish(),expected);
 tick(42);c.input();tick(12);assert.deepEqual(c.finish(),expected);
});
test('sleep and lock never accrue active, wait or idle time',()=>{
 const {clock:c,tick,gap}=setup();
 tick(6);c.pause(true);tick(400);c.input();c.pause(false);
 tick(1);c.input();tick(10);c.pause(true);tick(500);
 c.pause(false);tick(5);c.input();tick(7);gap();tick(8);
 assert.deepEqual(c.finish(),{seconds:17,waitSeconds:7,idleSeconds:13});
});
test('minimum time and count are independent; extended session respects user settings',()=>{
 const more=(elapsed,tasks,est=18,minSec=120,maxSec=180)=>AD.shouldContinue({elapsed,tasks,est,minSec,maxSec});
 assert.ok(more(200,2));assert.ok(more(119,20));assert.ok(!more(120,20));
 assert.ok(more(162,3));assert.ok(!more(163,3));assert.ok(!more(181,3));
 assert.ok(more(205,6,45,240,300));assert.ok(!more(285,6,45,240,300));
});

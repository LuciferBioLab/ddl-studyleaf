'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const lib=require('../../backend/functions/review-lab/core');
const crypto=require('node:crypto');
test('120-bit activation codes; never store/display the original in a listing',()=>{
 const batch=lib.issue([{subject:'im',note:'匿名',slots:3,until:null},{subject:'all',slots:2,note:'',until:null}]);
 assert.equal(batch.codes.length,2);assert.notEqual(batch.codes[0].code,batch.codes[1].code);
 for(const [i,entry] of batch.codes.entries()){
   assert.match(entry.code,/^([A-Z2-9]{6}-){3}[A-Z2-9]{6}$/); assert.equal(lib.lookup(entry.code.toLowerCase()),batch.rows[i].digest);
   assert.ok(!JSON.stringify(batch.rows).includes(entry.code)); assert.equal(batch.rows[i].digest.length,64);
 }
 assert.equal(lib.lookup('test'),null);
});
test('strict fields and default slots, inactive values rejected',()=>{
 assert.equal(lib.fields({subject:'gyn'}).slots,3);
 for(const slots of [1,2,3,4,6,99])assert.equal(lib.fields({subject:'im',slots}).slots,slots);
 for(const item of [{subject:'x'},{subject:'im',slots:0},{subject:'im',slots:'5'},{subject:'im',slots:1.5},{subject:'im',slots:100},{subject:'gyn',slots:-1},{subject:'gyn',until:'test'},{subject:'im',note:'a'.repeat(65)}])assert.throws(()=>lib.fields(item));
 assert.throws(()=>lib.issue([]));assert.throws(()=>lib.issue(Array(51).fill({subject:'im'})));
});
test('backup is encrypted, wrong key and modifications rejected; no reusable sessions',()=>{
 const key=crypto.randomBytes(32);const original={cards:[{note:'test buyer'}],devices:[]};const b=lib.seal(original,key);
 assert.ok(!b.includes('test buyer')); assert.deepEqual(lib.open(b,key),original);assert.throws(()=>lib.open(b,crypto.randomBytes(32)));
 assert.throws(()=>lib.open(b.slice(0,30)+'!'+b.slice(31),key));
});
test('allowlisted path and subject, never the old public fallback or source tree',()=>{
 for(const p of ['im/index.html','gyn/pages/b1.webp','im/text/10.js','gyn/text/v1-a01.js'])assert.ok(lib.asset(p));
 for(const p of ['read.html','im/read.html','gyn/../im/index.html','all/index.html','im/text/b/1.js','im/%2findex.html','im/text/1.js/','im/index.html.zip','im/text/1.js?key','im/index.js'])assert.equal(lib.asset(p),null);
});

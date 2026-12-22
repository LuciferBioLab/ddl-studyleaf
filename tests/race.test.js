'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {startDemo}=require('../examples/local.cjs');
const {random}=require('../functions/review-lab/core');

test('同一出口 16 个并发会话，三席上限、复访、缓存重新授权',async t=>{
 const d=await startDemo();t.after(()=>d.close());const origin=new URL(d.base).origin;
 const post=async(op,data,cookie='')=>{
  const r=await fetch(d.base+'api/'+op,{method:'POST',headers:{origin,'content-type':'application/json',cookie},body:JSON.stringify(data)});
  return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
 };
 const login=await post('admin/login',{ticket:d.ticket()});assert.equal(login.status,200);
 const staff=login.cookie;const [{code,id}]=(await post('admin/issue',{rows:[{subject:'im'}]},staff)).body.codes;
 const activate=device=>post('activate',{subject:'im',nickname:'23临床模拟',device,code});
 const devices=Array.from({length:16},()=>random());const rs=await Promise.all(devices.map(activate));
 assert.equal(rs.filter(r=>r.status===200).length,3);assert.equal(rs.filter(r=>r.body.error==='full').length,13);
 const i=rs.findIndex(r=>r.status===200);const again=await activate(devices[i]);assert.equal(again.status,200);
 assert(!('water' in again.body));assert.equal((await post('admin/list',{query:id},staff)).body.rows[0].devices.length,3);
 const asset='book/im/pages/demo.png';const read=(cookie,tag='')=>fetch(d.base+asset,{headers:{cookie,'If-None-Match':tag}});
 const response=await read(again.cookie);assert.equal(response.status,200);const etag=response.headers.get('etag');assert.ok(etag);await response.arrayBuffer();
 assert.equal((await read(again.cookie,etag)).status,304);assert.equal((await read('',etag)).status,401);
 assert.equal((await post('admin/freeze',{id},staff)).status,200);assert.notEqual((await read(again.cookie,etag)).status,304);
});

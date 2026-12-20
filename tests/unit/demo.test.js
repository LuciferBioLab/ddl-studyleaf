'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../../apps/demo/server.cjs');

test('localhost: real SQL, temporary admin, separate subjects, conditional cache and revocation', async t=>{
  const demo=await start(0);
  t.after(()=>demo.close());
  const u=demo.origin+'/review-lab/';
  const post=(path,payload,cookie='',origin=demo.origin)=>fetch(u+'api/'+path,{
    method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const read=(path,cookie='',extra={})=>fetch(u+'book/'+path,{headers:{cookie,...extra}});
  const cookie=r=>r.headers.get('set-cookie').split(';')[0];
  const login=demo.ticket();
  assert.equal((await post('admin/login',{ticket:login},'','https://wrong.invalid')).status,403);
  const a=await post('admin/login',{ticket:login});assert.equal(a.status,200);
  const staff=cookie(a);assert.equal((await post('admin/login',{ticket:login})).status,401);
  const creds=(await (await post('admin/issue',{rows:[{subject:'im'}]},staff)).json()).codes[0];
  const book='im/index.html',pic='im/pages/demo.png';
  assert.equal((await read(book)).status,401);
  const session=await post('activate',{code:creds.code,device:'f'.repeat(64),subject:'im'});
  assert.equal(session.status,200);const me=cookie(session);
  assert.equal((await read('gyn/index.html',me)).status,401);
  assert.match(await (await read(book,me)).text(),/演示/);
  const image=await read(pic,me);assert.equal(image.status,200);
  const cache={'if-none-match':image.headers.get('etag')};assert.equal((await read(pic,me,cache)).status,304);
  assert.equal((await post('admin/revoke',{id:creds.id},staff)).status,200);
  assert.equal((await read(pic,me,cache)).status,401);
  assert.equal((await read(book,me)).status,401);
});

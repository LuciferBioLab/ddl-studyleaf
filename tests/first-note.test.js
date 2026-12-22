'use strict';
// Isolated database and randomly issued fixtures only; no hosted URLs or credentials.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {start}=require('./admin-local.cjs'),lib=require('../functions/review-lab/core');
async function fixtures(t){
 const d=await start();t.after(()=>d.close());
 const issue=async fields=>(await d.call('issue',{rows:[{subject:'im',...fields}]})).data.codes[0];
 const row=async card=>(await d.call('lookup',{codes:[card.code]})).data.rows[0];
 const activate=(card,nickname,device=lib.random(),subject=card.subject)=>d.call('activate',{code:card.code,device,subject,nickname,note:'ignore',slots:90,swaps_left:60},'',false);
 return {...d,issue,row,activate};
}
test('首次激活：同一请求写备注、后台可搜，学生、设备、日志均无备注',async t=>{
 const {issue,activate,row,call,calls,pg}=await fixtures(t);
 for(const subject of ['im','gyn']){
  const card=await issue({subject}),nickname=subject==='im'?'23临床王五':'23护理沈六',device=lib.random();calls.length=0;
  const a=await activate(card,'  '+nickname+'  ',device);assert.equal(a.status,200);
  assert.deepEqual(calls.map(x=>x[0]),['activate']);assert.equal(JSON.stringify(a.data).includes(nickname),false);
  const check=await call('check',{subject},a.headers.get('set-cookie').split(';')[0],false);
  assert.equal(check.status,200);assert.ok(!JSON.stringify(check.data).includes(nickname));
  let q=await row(card);assert.equal(q.note,nickname);assert.equal(q.slots,3);assert.equal(q.swaps_left,2);assert.equal(q.devices.length,1);
  assert.ok(!JSON.stringify(q.devices).includes(nickname));assert.deepEqual((await call('list',{query:nickname})).data.rows.map(r=>r.id),[card.id]);
  assert.equal((await call('export',{})).data.rows.find(r=>r.id===card.id).note,nickname);
  for(const who of [device,lib.random(),lib.random()])assert.equal((await activate(card,'23临床另一个人',who)).status,200);
  assert.equal((await activate(card,'23临床第四个')).data.error,'full');q=await row(card);assert.equal(q.note,nickname);assert.equal(q.devices.length,3);
  assert.ok(!JSON.stringify((await pg.query('select * from rev_lab.audit')).rows).includes(nickname));
 }
});
test('已有备注、旧浏览器、旧码空备注、全部解绑、管理员清空后都不能由学生改写',async t=>{
 const {issue,activate,row,call,pg}=await fixtures(t);
 const card=await issue({note:'已有管理备注'});assert.equal((await activate(card,'23临床不能覆盖')).status,200);assert.equal((await row(card)).note,'已有管理备注');
 const x=await issue({});assert.equal((await activate(x,undefined)).status,400);assert.equal((await row(x)).devices.length,0);await pg.query('update rev_lab.cards set activated_once=true where id=$1',[x.id]);assert.equal((await activate(x,'23临床不能补填')).status,200);assert.equal((await row(x)).note,'');
 const y=await issue({});assert.equal((await activate(y,'23临床早晨')).status,200);assert.equal((await row(y)).note,'23临床早晨');
 assert.equal((await call('bulk',{action:'edit',targets:[{id:y.id,code:y.code,state:'active'}],patch:{note:''}})).status,200);
 assert.equal((await call('reset',{id:y.id})).status,200);
 await pg.query('delete from rev_lab.audit where card=$1',[y.id]);
 assert.equal((await activate(y,'23临床解绑后不能补写')).status,200);assert.equal((await row(y)).note,'');
 const z=await issue({});assert.equal((await activate(z,'23临床陈晨')).status,200);
 await pg.query('update rev_lab.cards set activated_once=null,note=DEFAULT where id=$1',[z.id]); // existing binding before upgrade
 assert.equal((await activate(z,'23临床旧使用者')).status,200);assert.equal((await row(z)).note,'');
});
test('无效输入、错误科目和过期授权均不保存备注、不占名额；并行首次提交只留一个',async t=>{
 const {issue,activate,row}=await fixtures(t);const card=await issue({});
 for(const v of [null,123,{},'行\n断','x'.repeat(33),'\u202eabc',card.code,'\ud800'])assert.equal((await activate(card,v)).status,400);
 assert.equal((await activate(card,'23临床不能写入',lib.random(),'gyn')).data.error,'subject');
 const expired=await issue({until:'2025-01-01T00:00:00.000Z'});assert.equal((await activate(expired,'23临床不能写入')).data.error,'expired');
 for(const c of [card,expired]){const r=await row(c);assert.equal(r.note,'');assert.equal(r.devices.length,0)}
 const ok=await Promise.all(['23临床张甲','23临床张乙'].map(n=>activate(card,n)));assert.ok(ok.every(x=>x.status===200));
 const r=await row(card);assert.ok(['23临床张甲','23临床张乙'].includes(r.note));assert.equal(r.devices.length,2);
});

'use strict';
// All freezes and reactivations below use fresh synthetic records in a private in-memory DB.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {start}=require('./admin-local.cjs'),lib=require('../functions/review-lab/core');
async function fixtures(t){
 const d=await start();t.after(()=>d.close());
 const issue=async fields=>(await d.call('issue',{rows:[{subject:'im',note:'管理员旧备注',...fields}]})).data.codes[0];
 const row=async card=>(await d.call('lookup',{codes:[card.code]})).data.rows[0];
 const activate=(card,device,nickname,subject=card.subject)=>d.call('activate',{code:card.code,device,subject,nickname,rename_pending:true,note:'不可直接写入'},'',false);
 const bulk=(action,cards)=>d.call('bulk',{action,targets:cards.map(({id,code})=>({id,code,state:action==='unfreeze'?'frozen':'active'}))});
 const control=async(op,{id})=>assert.equal((await d.call(op,{id})).status,200);
 return {...d,issue,row,activate,bulk,control};
}
test('单码解冻：原设备重新激活必须填写名字，成功覆盖一次，不能读取旧备注或消耗换绑次数',async t=>{
 const {issue,activate,control,row,call,pg}=await fixtures(t);
 const card=await issue({slots:1}),device=lib.random();
 const first=await activate(card,device,'23临床首次填写');assert.equal(first.status,200);
 const cookie=first.headers.get('set-cookie').split(';')[0],before=await row(card);
 assert.equal(before.note,'管理员旧备注');
 await control('freeze',card);assert.equal((await activate(card,device,'23临床冻结中')).data.error,'frozen');
 await control('unfreeze',card);assert.equal((await call('check',{subject:'im'},cookie,false)).status,401);
 for(const value of [undefined,'  ','\u200b']){
  const r=await activate(card,device,value);assert.equal(r.data.error,'rename_required');assert.equal(r.status,400);
  assert.equal(r.headers.get('set-cookie'),null);assert.ok(!JSON.stringify(r.data).includes(before.note));
 }
 assert.equal((await activate(card,device,'23临床越科','gyn')).data.error,'subject');
 assert.equal((await activate(card,device,'x'.repeat(33))).data.error,'nickname');
 assert.equal((await activate(card,lib.random(),'23临床设备已满')).data.error,'full');
 assert.equal((await row(card)).note,before.note);
 const accepted=await activate(card,device,'  23临床新昵称  ');assert.equal(accepted.status,200);
 for(const word of [before.note,'新昵称','rename_pending','nickname'])assert.ok(!JSON.stringify(accepted.data).includes(word));
 const after=await row(card);assert.equal(after.note,'23临床新昵称');assert.equal(after.devices.length,1);
 assert.equal(after.devices[0].id,before.devices[0].id);assert.equal(after.devices[0].bound,before.devices[0].bound);
 assert.equal(after.swaps_left,2);assert.equal(after.slots,1);assert.equal(after.until_at,before.until_at);
 assert.equal((await call('list',{query:'新昵称'})).data.rows[0].id,card.id);
 assert.ok(!JSON.stringify((await pg.query('select * from rev_lab.audit')).rows).includes('新昵称'));
 assert.equal((await activate(card,device,'23临床不能重复覆盖')).status,200);
 assert.equal((await activate(card,device,'23临床重复')).status,200);assert.equal((await row(card)).note,'23临床新昵称');
 await control('freeze',card);await control('unfreeze',card);
 assert.equal((await activate(card,device,'23临床下一轮')).status,200);assert.equal((await row(card)).note,'23临床下一轮');
});
test('批量解冻：只作用于选中码，各自独立，首次新设备与旧设备同时提交仅一个名字生效',async t=>{
 const {issue,activate,bulk,row,call,pg}=await fixtures(t);
 const a=await issue({subject:'gyn'}),b=await issue({}),outside=await issue({note:'其他备注'}),old=lib.random();
 assert.equal((await activate(a,old,'23临床最早')).status,200);
 assert.equal((await bulk('freeze',[a,b])).data.changed,2);
 assert.equal((await bulk('unfreeze',[a,b])).data.changed,2);
 assert.equal((await bulk('unfreeze',[a,b])).status,409);
 const none=await activate(b,lib.random(),' ');assert.equal(none.data.error,'rename_required');assert.equal((await row(b)).devices.length,0);
 const both=await Promise.all([activate(a,old,'23临床张甲'),activate(a,lib.random(),'23临床张乙')]);assert.ok(both.every(r=>r.status===200));
 const winner=(await row(a)).note;assert.ok(['23临床张甲','23临床张乙'].includes(winner));
 await activate(a,lib.random(),'23临床张丙');assert.equal((await row(a)).note,winner);
 assert.equal((await activate(b,lib.random(),'23临床内科新名字')).status,200);assert.equal((await row(b)).note,'23临床内科新名字');
 assert.equal((await row(b)).swaps_left,2);
 await call('unfreeze',{id:outside.id});assert.equal((await activate(outside,lib.random(),'23临床绕过')).status,200);
 assert.equal((await row(outside)).note,'其他备注');
 await call('unfreeze',{id:b.id});await activate(b,lib.random(),'23临床不能再改');assert.equal((await row(b)).note,'23临床内科新名字');
 assert.equal((await pg.query('select count(*)::int as n from rev_lab.cards where rename_pending is true')).rows[0].n,0);
});
test('旧码与备份：新版解冻兼容原有绑定；有待填名字的记录可恢复，失效码不被改写',async t=>{
 const {legacy,activate,control,row,call,pg,issue}=await fixtures(t);
 const card=legacy[0],device=lib.random();await activate(card,device,'23临床李四');await control('freeze',card);
 await pg.query('update rev_lab.cards set activated_once=null where id=$1',[card.id]);
 await control('unfreeze',card);const {file}=(await call('backup')).data;
 await pg.query('delete from rev_lab.cards where id=$1',[card.id]);
 assert.equal((await call('restore',{file})).data.restored,1);
 assert.equal((await activate(card,device)).data.error,'rename_required');
 await activate(card,device,'23临床恢复后');assert.equal((await row(card)).note,'23临床恢复后');
 const expired=await issue({until:'2025-01-01T00:00:00.000Z'});await control('freeze',expired);await control('unfreeze',expired);
 assert.equal((await activate(expired,device,'23临床过期尝试')).data.error,'expired');assert.equal((await row(expired)).note,'管理员旧备注');
 await control('revoke',card);assert.equal((await activate(card,device,'23临床撤销尝试')).data.error,'revoked');assert.equal((await row(card)).note,'23临床恢复后');
});

'use strict';
// Local SQL and HTTP only. Never use a live license in these tests.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {start}=require('./admin-local.cjs'),lib=require('../functions/review-lab/core');
test('已绑定：按当前最近绑定跨页排序，含冻结、过滤未绑定、与备注联查，不更新授权',async t=>{
 const d=await start();t.after(()=>d.close());
 const cards=(await d.call('issue',{rows:Array.from({length:36},(_,i)=>({subject:i%2?'gyn':'im',note:i%2?'分组乙':'分组甲'}))})).data.codes;
 const list=async(bindingOrder,skip=0,query='')=>{
  const r=await d.call('list',{bindingOrder,skip,query});assert.equal(r.status,200);return r.data.rows;
 };
 const ids=rows=>rows.map(x=>x.id);
 const bind=async i=>{const {subject,code}=cards[i];assert.equal((await d.call('activate',{nickname:'23临床张三',subject,code,device:lib.random()},'',false)).status,200)};
 for(let i=0;i<33;i++){
  await bind(i);
  await d.pg.query(`update rev_lab.devices set bound='2026-01-01 00:00+00'::timestamptz+$2::int*interval '1 day',seen='2026-06-01 00:00+00'::timestamptz-$2::int*interval '1 day' where card=$1`,[cards[i].id,i]);
 }
 await bind(0); // Earliest first device, latest second device.
 await d.pg.query(`update rev_lab.devices set bound='2026-03-01 00:00+00' where card=$1 and bound>'2026-01-01 00:00+00'`,[cards[0].id]);
 await d.pg.query("update rev_lab.cards set state='frozen' where id=$1",[cards[32].id]);
 const snapshot=async()=> (await d.pg.query('select (select jsonb_agg(to_jsonb(x) order by id) from rev_lab.cards x) as cards,(select jsonb_agg(to_jsonb(y) order by id) from rev_lab.devices y) as devices')).rows;
 const before=await snapshot(),all=await list();assert.equal(all[0].matches,38);assert.deepEqual(await list('all'),all);
 const desc=[cards[0],...cards.slice(1,33).reverse()],first=await list('newest');
 assert.equal(first[0].matches,33);assert.equal(first.length,30);assert.equal(first[0].devices.length,2);assert.equal(first[1].state,'frozen');
 assert.deepEqual(ids([...first,...await list('newest',30)]),ids(desc));
 assert.deepEqual(ids([...await list('oldest'),...await list('oldest',30)]),ids(desc).reverse());
 assert.deepEqual(ids(await list('newest',0,'分组乙')),ids(desc.filter(c=>c.subject==='gyn')));
 assert.deepEqual(await list('oldest',0,cards[35].id),[]);
 assert.deepEqual(await snapshot(),before);
});
test('绑定筛选只允许管理员，拒绝非法排序；同一时刻排序稳定，完全解绑后不出现',async t=>{
 const d=await start();t.after(()=>d.close());
 assert.equal((await d.call('list',{bindingOrder:'newest'},'')).data.error,'admin');
 for(const bindingOrder of ['wrong',false,null,{}])assert.equal((await d.call('list',{bindingOrder})).status,400);
 for(const {subject,code} of d.legacy){
  const activation=await d.call('activate',{nickname:'23临床张三',subject,code,device:lib.random()},'',false);
  assert.equal(activation.status,200);
  const student=activation.headers.get('set-cookie').split(';')[0];
  const check=await d.call('check',{subject},student,false);assert.equal(check.status,200);
  for(const payload of [activation.data,check.data]){
   for(const field of ['note','nickname','devices','bound','seen','swaps_left','rows','state','digest','sealed_code'])assert.ok(!(field in payload));
  }
  for(const op of ['list','lookup','reveal','export','backup']){
   const r=await d.call(op,{bindingOrder:'newest'},student);
   assert.equal(r.status,401);assert.equal(r.data.error,'admin');assert.ok(!('rows' in r.data));
  }
 }
 await d.pg.exec("update rev_lab.devices set bound='2026-02-01 00:00+00'");
 const get=async()=> (await d.call('list',{bindingOrder:'newest'})).data.rows.map(r=>r.id);
 assert.deepEqual(await get(),d.legacy.map(r=>r.id).sort());
 await d.call('reset',{id:d.legacy[0].id});assert.deepEqual(await get(),[d.legacy[1].id]);
});

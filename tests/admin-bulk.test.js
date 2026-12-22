'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {start}=require('./admin-local.cjs'),lib=require('../functions/review-lab/core');
test('仅管理员能按码匹配、补存和查看；旧码、旧备份与学生鉴权兼容',async t=>{
 const d=await start();t.after(()=>d.close());const {call,legacy,pg,sk}=d;
 const old=legacy[0],issued=await call('issue',{rows:[{subject:'im'}]}),fresh=issued.data.codes[0];
 const list=(await call('list')).data;
 for(const op of ['lookup','reveal','bulk']){
   assert.equal((await call(op,{},'')).status,401);
   assert.equal((await call(op,{},'rlLearn_im='+lib.random())).status,401);
   assert.equal((await call(op,{},'',false)).status,404);
 }
 const query=await call('lookup',{codes:[old.code.toLowerCase(),lib.issue([{subject:'im'}]).codes[0].code,fresh.code.replaceAll('-','')]});
 assert.equal(query.status,200);assert.deepEqual(query.data.rows.map(x=>[x.pos,x.id,x.saved]),[[0,old.id,false],[2,fresh.id,true]]);
 const ids=[old.id,fresh.id],first=await call('reveal',{ids});assert.equal(first.status,200);
 assert.match(first.headers.get('cache-control'),/no-store/);assert.deepEqual(first.data.codes,[{id:fresh.id,code:fresh.code}]);
 const target={id:old.id,code:old.code.toLowerCase(),state:'active'};
 assert.equal((await call('bulk',{action:'remember',targets:[target]})).data.changed,1);
 assert.equal((await call('reveal',{ids:[old.id]})).data.codes[0].code,old.code);
 for(const op of ['lookup','reveal','bulk']){
   const value=op==='lookup'?{codes:[old.code]}:op==='reveal'?{ids}:{targets:[target],action:'freeze'};
   assert.equal((await call(op,value,'rlStaff='+lib.random())).status,401);
 }
 const dbRows=(await pg.query('select * from rev_lab.cards')).rows;
 assert.equal(dbRows.filter(x=>x.sealed_code?.startsWith('RL1.')).length,2);
 const student=await call('activate',{nickname:'23临床张三',subject:'im',code:old.code,device:lib.random()},'',false);
 assert.equal(student.status,200);
 const safe=JSON.stringify([list,query.data,student.data,(await call('export')).data,(await pg.query('select * from rev_lab.audit')).rows]);
 assert.ok(!/sealed_code|RL1\.|"digest"|swaps_left.*sealed/.test(safe));
 for(const c of [old,fresh]){
  assert.ok(!safe.includes(c.code));
  assert.ok(!JSON.stringify([dbRows,d.calls]).includes(c.code));
 }
 const swapped=await pg.query('update rev_lab.cards set sealed_code=(select sealed_code from rev_lab.cards where id=$1) where id=$2',[fresh.id,old.id]);
 assert.equal(swapped.affectedRows,1);assert.notEqual((await call('reveal',{ids:[old.id]})).status,200);
 assert.equal((await d.rpc('restore',{sk,data:d.oldBackup})).restored,0);
 await pg.exec('reset role;set role anon');await assert.rejects(d.rpc('reveal',{sk,ids},'review_lab_manage'),/permission denied/);
});
test('六行、五十行批量处理：只改勾选字段、原子失败、冻结解冻及撤销不可逆',async t=>{
 const d=await start();t.after(()=>d.close());const {call,pg}=d;
 const until='2032-05-01T15:01:02.123Z';
 const rows=Array.from({length:50},(_,i)=>({subject:i%2?'gyn':'im',note:'记录'+i,until}));
 const issued=await call('issue',{rows});assert.equal(issued.status,200);
 const codes=issued.data.codes,all=codes.map(({id,code})=>({id,code,state:'active'}));
 const targets=all.slice(0,6),find=async()=> (await call('lookup',{codes:all.map(x=>x.code)})).data.rows;
 assert.equal((await find()).length,50);
 const apply=(action,items=targets,patch)=>call('bulk',{action,targets:items,patch});
 for(const bad of [[],[targets[0],targets[0]],Array(101).fill(targets[0])])assert.equal((await apply('revoke',bad)).status,400);
 for(const patch of [{},{slots:0},{slots:'2'},{state:'revoked'},{until:'invalid'},{subject:'oops'},{swaps_left:-1},{note:9}])assert.equal((await apply('edit',targets,patch)).status,400);
 assert.equal((await apply('freeze',[targets[0],{...targets[1],code:all[2].code}])).status,409);
 assert.equal((await apply('edit',all,{slots:7})).data.changed,50);
 let result=await find();assert.ok(result.every((r,i)=>r.slots===7&&r.note===rows[i].note&&r.subject===rows[i].subject&&new Date(r.until_at).toISOString()===until&&r.swaps_left===2));
 const item=targets[3],login=async()=>call('activate',{nickname:'23临床张三',subject:'gyn',code:item.code,device:lib.random()},'',false);
 const first=await login();assert.equal(first.status,200);assert.equal((await login()).status,200);
 const session=first.headers.get('set-cookie').split(';')[0];
 assert.equal((await apply('edit',targets,{slots:1,subject:'all'})).data.error,'bound');
 assert.ok((await find()).every(r=>r.slots===7&&r.subject!=='all'));
 assert.equal((await apply('freeze')).data.changed,6);
 assert.equal((await call('check',{subject:'gyn'},session,false)).status,401);
 assert.equal((await apply('revoke')).status,409);
 assert.equal((await apply('unfreeze',targets.map(r=>({...r,state:'frozen'})))).data.changed,6);
 assert.equal((await apply('edit',targets,{until:null,note:'新备注',swaps_left:4,subject:'all'})).data.changed,6);
 result=await find();assert.ok(result.slice(0,6).every(r=>r.until_at===null&&r.subject==='all'&&r.swaps_left===4&&r.note==='新备注'));
 assert.ok(result.slice(6).every(r=>r.note!=='新备注'&&r.state==='active'));
 assert.equal((await apply('revoke')).data.changed,6);assert.notEqual((await apply('unfreeze',targets.map(x=>({...x,state:'revoked'})))).status,200);
 assert.equal((await login()).status,403);assert.equal((await find()).filter(r=>r.state==='revoked').length,6);
 assert.equal((await pg.query("select count(*)::int as n from rev_lab.audit where event='revoke'")).rows[0].n,6);
});
test('会话剩余时长来自服务端；百条历史记录可一次补存，不改授权字段与绑定，过期后不返回明码',async t=>{
 const d=await start();t.after(()=>d.close());const {sk,pg,call}=d;
 const old=[...d.legacy];for(const count of [50,48]){
  const b=lib.issue(Array.from({length:count},()=>({subject:count===50?'gyn':'im'})));
  assert.ok((await d.rpc('issue',{sk,rows:b.rows})).ok);old.push(...b.codes);
 }
 const snapshot=async()=> (await pg.query("select to_jsonb(t)-'sealed_code' as record from rev_lab.cards t order by id")).rows;
 const before=await snapshot();assert.equal((await call('lookup',{codes:old.map(r=>r.code)})).data.rows.length,100);
 assert.equal((await call('bulk',{action:'remember',targets:old.map(({code,id})=>({code,id,state:'active'}))})).data.changed,100);
 assert.deepEqual(await snapshot(),before);
 const ids=old.map(r=>r.id);assert.deepEqual((await call('reveal',{ids})).data.codes,old.map(({code,id})=>({code,id})));
 await pg.query("update rev_lab.staff set expires=now()+interval '4 minutes' where token=$1",[sk]);
 const {staffTtl}= (await call('list')).data;assert.ok(staffTtl>230000&&staffTtl<=240000);
 await pg.query("update rev_lab.staff set expires=now()-interval '1 second' where token=$1",[sk]);
 for(const [op,body] of [['reveal',{ids}],['lookup',{codes:old.map(r=>r.code)}],['list',{}]])assert.equal((await call(op,body)).status,401);
});

'use strict';
// All data and sessions are local to this PGlite process.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {start}=require('./admin-local.cjs'),lib=require('../functions/review-lab/core');
async function fixture(t){
 const d=await start();t.after(()=>d.close());
 const issue=async (subject='im',note='')=>(await d.call('issue',{rows:[{subject,note}]})).data.codes[0];
 const activate=(card,nickname)=>d.call('activate',{subject:card.subject,code:card.code,device:lib.random(),nickname},'',false);
 const login=async (card,nickname='23临床王同学')=>{const r=await activate(card,nickname);assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]};
 const ask=ids=>d.call('request_name',{ids});
 const submit=(cookie,nickname,subject='im',extra={})=>d.call('name',{nickname,subject,...extra},cookie,false);
 const row=async c=>(await d.call('list',{query:c.id})).data.rows[0];
 return {...d,issue,activate,login,ask,submit,row};
}
test('两科手动激活必须填写年级、专业和姓名，允许不同专业和四位年份，错误不占名额',async t=>{
 const {issue,activate,row}=await fixture(t);
 for(const [s,name,expected] of [['im','23临床张三','23临床张三'],['gyn',' 2023级 护理 李四 ','2023级护理李四']]){
  const card=await issue(s);
  for(const invalid of [undefined,' ','小雨','23临床','裸名字','23临床🍀','23临床<李四>','23临床abcdef\n','23临床\u200b张三',card.code])assert.equal((await activate(card,invalid)).status,400);
  for(const v of ['John','23临床张a三','23临床王ＸＹ','23临床𝙕张三']){
   const r=await activate(card,v);assert.equal(r.status,400);assert.equal(r.data.message,'请使用中文填写专业和姓名，不要输入英文字母。');assert.equal(r.headers.get('set-cookie'),null);
  }
  assert.equal((await row(card)).devices.length,0);
  const ok=await activate(card,name);assert.equal(ok.status,200);assert.ok(!JSON.stringify(ok.data).includes(expected));assert.equal((await row(card)).note,expected);
 }
});
test('要求重填只影响选中且有效的已绑定账号；只在重开提示，不占名额，不改凭证、换绑或已有进度',async t=>{
 const {issue,login,ask,submit,row,call,base,pg}=await fixture(t);
 const card=await issue('im','旧的私有备注'),other=await issue('gyn'),fresh=await issue(),frozen=await issue(),revoked=await issue(),expired=await issue();
 const session=await login(card),second=await login(card),otherCookie=await login(other);
 for(const c of [frozen,revoked,expired])await login(c);
 await call('freeze',{id:frozen.id});await call('revoke',{id:revoked.id});await pg.query("update rev_lab.cards set until_at=now()-interval '1 day' where id=$1",[expired.id]);
 const ids=[card,fresh,frozen,revoked,expired].map(c=>c.id);
 assert.equal((await call('request_name',{ids},session)).status,401);
 assert.equal((await call('request_name',{ids},session,false)).status,404);
 assert.equal((await ask([])).status,400);assert.equal((await ask(['bad'])).status,400);
 assert.notEqual((await submit(session,'23临床擅自改')).status,200);
 const snapshot=async()=> (await pg.query('select id,card,mark,session_key,bound from rev_lab.devices order by id')).rows;
 const before=await snapshot();assert.deepEqual((await ask(ids)).data,{changed:1});assert.equal((await ask(ids)).data.changed,0);
 assert.equal((await row(card)).rename_pending,true);assert.equal((await row(card)).note,'旧的私有备注');
 for(const c of [other,fresh,frozen,expired,revoked])assert.ok(!(await row(c)).rename_pending);
 const cookie=session+'; '+otherCookie;
 const page=await fetch(base+'book/im/index.html',{headers:{cookie}}),html=await page.text();
 assert.equal(page.status,403);assert.match(html,/data-name-only="yes"/);assert.doesNotMatch(html,/旧的私有备注|id="data"/);
 assert.equal((await call('check',{subject:'gyn'},cookie,false)).status,200);
 assert.equal((await call('check',{subject:'im'},cookie,false)).data.error,'profile_required');
 const asset=(await pg.query(`select public.review_lab_api('check',jsonb_build_object('mk',mark,'sk',session_key,'subject','im','count','no')) result from rev_lab.devices where card=$1 limit 1`,[card.id])).rows[0].result;
 assert.equal(asset.card,card.id);
 assert.equal((await submit('', '23临床张三')).status,401);assert.equal((await submit(session,'23临床张三','gyn')).status,401);
 assert.equal((await submit(session.replace('rlLearn_im=', 'rlLearn_gyn='),'23临床张三','gyn')).status,403);
 assert.equal((await submit(session,'23临床A张三')).data.message,'请使用中文填写专业和姓名，不要输入英文字母。');
 assert.equal((await submit(session,'随便写')).status,400);assert.equal((await row(card)).note,'旧的私有备注');
 const one=await submit(session,'23临床张三','im',{id:other.id});assert.deepEqual(one.data,{ok:true});
 assert.equal((await submit(second,'24口腔李四')).data.error,'not_pending');
 const r=await row(card);assert.equal(r.note,'23临床张三');assert.equal(r.rename_pending,false);assert.equal(r.swaps_left,2);assert.equal(r.devices.length,2);
 assert.equal((await row(other)).note,'23临床王同学');assert.deepEqual(await snapshot(),before);
 for(const who of [session,second])assert.equal((await call('check',{subject:'im'},who,false)).status,200);
 assert.ok(!JSON.stringify((await pg.query('select * from rev_lab.audit')).rows).includes('张三'));
});
test('整批要求重填可跨 30 条分页，未提交前保留备注，已冻结会话及错误科目不可写',async t=>{
 const {call,ask,row,login,submit}=await fixture(t);
 const cards=(await call('issue',{rows:Array.from({length:34},()=>({subject:'gyn',note:'原备注'}))})).data.codes;
 const sessions=[];for(const c of cards)sessions.push(await login(c));
 assert.equal((await ask(cards.map(c=>c.id))).data.changed,34);
 const last=(await call('list',{skip:30,bindingOrder:'newest'})).data.rows;assert.equal(last.length,4);assert.ok(last.every(r=>r.rename_pending&&r.note==='原备注'));
 await call('freeze',{id:cards[0].id});assert.equal((await submit(sessions[0],'23口腔张三','gyn')).status,401);
 assert.equal((await row(cards[0])).note,'原备注');
 assert.equal((await submit(sessions[1],'23口腔张三','gyn')).status,200);assert.equal((await row(cards[1])).note,'23口腔张三');
});

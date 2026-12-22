'use strict';
// Real local HTTP and PostgreSQL, synthetic codes and books only. No cloud login.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {start}=require('./admin-local.cjs'),{hash,random}=require('../functions/review-lab/core');
const cookie=r=>r.headers.get('set-cookie').split(';')[0];
const activate=(d,card,subject)=>d.call('activate',{nickname:'23临床张三',code:card.code,device:random(),subject},'',false);
const issue=async(d,subject)=>{const r=await d.call('issue',{rows:[{subject}]});assert.equal(r.status,200);return r.data.codes[0]};

test('妇科2 独立入口、授权和私有版本：原单科及双科不会占用名额或读到新资料',async t=>{
 const files={'index.html':'<head></head><body>测试内容<script></script></body>','text/a.js':'test()','pages/1.webp':'demo'};
 const hashes=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,hash(v)]));
 const m=JSON.stringify({subject:'gyn2',files:hashes}),v=hash(m),objects=new Map([['books/gyn2/manifests/'+v,Buffer.from(m)],...Object.entries(files).map(([k,data])=>['books/gyn2/objects/'+hashes[k],Buffer.from(data)])]);
 let reads=0;const d=await start({load:async k=>{reads++;return objects.get(k)}});t.after(()=>d.close());
 const get=(path,auth='')=>fetch(d.base+'book/gyn2/'+path,{headers:{cookie:auth}});
 const gate=await get('index.html');assert.equal(gate.status,401);
 const h=await gate.text();assert.match(h,/data-subject="gyn2"/);assert.match(h,/>妇科2<\/p>/);assert.doesNotMatch(h,/id="data"|id="portal"|妇科2学/);
 for(const p of ['read.html','index.html.bak','v/'+v+'/index.html'])assert.equal((await get(p)).status,404);
 await d.pg.exec(`reset role;insert into rev_lab.releases(subject,version,active) values('gyn2','${v}',true);set role service_role;`);
 const dual=await issue(d,'all'),course=await issue(d,'gyn2');
 for(const c of [...d.legacy,dual]){
  const wrong=await activate(d,c,'gyn2');assert.equal(wrong.status,403);assert.equal(wrong.data.error,'subject');assert.equal(wrong.headers.has('set-cookie'),false);
  assert.equal((await d.call('lookup',{codes:[c.code]})).data.rows[0].devices.length,0);
 }
 for(const s of ['im','gyn'])assert.equal((await activate(d,course,s)).status,403);
 const dualSession=cookie(await activate(d,dual,'gyn'));
 for(const s of ['im','gyn'])assert.equal((await d.call('check',{subject:s},dualSession,false)).status,200);
 const disguised=dualSession.replace('rlLearn_all=','rlLearn_gyn2=');
 for(const p of ['index.html','text/a.js','v/'+v+'/pages/1.webp'])assert.equal((await get(p,disguised)).status,403);
 assert.equal(reads,0);
 const auth=cookie(await activate(d,course,'gyn2'));assert.match(auth,/^rlLearn_gyn2=/);
 assert.equal((await d.call('check',{},auth,false)).data.subject,'gyn2');
 assert.equal((await get('index.html',auth+'; '+dualSession)).headers.get('x-book-version'),v);
 assert.equal((await get('v/'+v+'/text/a.js',auth)).status,200);
 assert.equal((await get('v/'+random()+'/text/a.js',auth)).status,404);
 assert.deepEqual((await d.call('probe',{subject:'gyn2'})).data,{version:v,count:3});
 assert.equal((await d.call('freeze',{id:course.id})).status,200);
 assert.equal((await get('v/'+v+'/text/a.js',auth)).status,401);
});

test('妇科2 可单独签发、修改、批量修改，旧协管需主管显式追加科目',async t=>{
 const d=await start();t.after(()=>d.close());
 const card=await issue(d,'gyn2');assert.equal(card.slots,3);assert.equal((await d.call('edit',{id:card.id,subject:'gyn'})).status,200);
 const result=await d.call('bulk',{action:'edit',patch:{subject:'gyn2'},targets:[{id:card.id,code:card.code,state:'active'}]});assert.equal(result.data.changed,1);
 assert.equal((await d.call('lookup',{codes:[card.code]})).data.rows[0].subject,'gyn2');
 for(const [page,pat] of [['admin',/gyn2:'妇科2'/],['admin/team',/name="subject" value="gyn2"/],['assist',/gyn2:'妇科2'/],['',/id="gyn2".*book\/gyn2\/index.html/]])assert.match(await (await fetch(d.base+page)).text(),pat);
 const until=new Date(Date.now()+86400000).toISOString(),expires=new Date(Date.now()+2*86400000).toISOString();
 for(const [name,subjects,allowed] of [['先前范围',['im','gyn'],false],['新范围',['gyn2'],true],['三科',['im','gyn','gyn2'],true]]){
  const r=await d.call('team_create',{name,subjects,rights:['issue'],quota:2,expires});assert.equal(r.status,200);
  const ses=cookie(await d.call('assist/login',{name,secret:r.data.secret},'',false));
  const issued=await d.call('assist/issue',{subject:'gyn2',until},ses,false);assert.equal(issued.status,allowed?200:403);
  assert.notEqual((await d.call('assist/issue',{subject:'all',until},ses,false)).status,200);
 }
 assert.equal((await d.call('issue',{rows:[{subject:'gyn20'}]})).status,400);
});

test('自助接入：只显示已登记科目，旧双科和协管不自动扩权，未知编号不可签发',async t=>{
 const d=await start();t.after(()=>d.close());const s='d123456abcdef',url=d.base+'book/'+s+'/index.html';
 assert.equal((await fetch(url)).status,404);
 assert.notEqual((await d.call('issue',{rows:[{subject:s}]})).status,200);
 await d.pg.exec(`reset role;insert into rev_lab.subject_catalog(code,name) values('${s}','内科3');set role service_role;`);
 const gate=await fetch(url);assert.equal(gate.status,401);assert.ok((await gate.text()).includes('>内科3</p>'));
 for(const page of ['admin','admin/team','assist','']){const h=await (await fetch(d.base+page)).text();assert.ok(h.includes(s)&&h.includes('内科3'),page)}
 const c=await issue(d,s),dual=await issue(d,'all');assert.equal((await activate(d,dual,s)).status,403);
 const act=await activate(d,c,s);assert.equal(act.status,200);assert.ok(cookie(act).startsWith('rlLearn_'+s+'='));
 assert.equal((await d.call('check',{subject:s},cookie(act),false)).status,200);
 assert.equal((await d.call('check',{},cookie(act),false)).data.subject,s);
 assert.equal((await activate(d,c,'gyn2')).status,403);
 const until=new Date(Date.now()+86400000).toISOString(),expires=new Date(Date.now()+2*86400000).toISOString();
 for(const [name,subjects,allowed] of [['新科协管',[s],true],['旧科协管',['gyn','im','gyn2'],false]]){
  const r=await d.call('team_create',{name,subjects,rights:['issue'],quota:1,expires});assert.equal(r.status,200);
  const ses=cookie(await d.call('assist/login',{name,secret:r.data.secret},'',false));
  assert.equal((await d.call('assist/issue',{subject:s,until},ses,false)).status,allowed?200:403);
 }
 await assert.rejects(d.pg.exec(`insert into rev_lab.subject_catalog(code,name) values('dabcdef123456','甲科')`));
});

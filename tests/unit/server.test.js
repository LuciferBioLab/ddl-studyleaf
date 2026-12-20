'use strict';
const test=require('node:test'), assert=require('node:assert/strict'),crypto=require('node:crypto');
const {makeServer,verifyTicket}=require('../../backend/functions/review-lab/index');
const fs=require('fs'),path=require('path');
const key=crypto.randomBytes(32), origin='https://test.invalid';
const nonce='12345ABC';
function otp(bucket){return nonce+'-'+crypto.createHmac('sha256',key).update('admin:'+bucket+':'+nonce).digest('hex').slice(0,12).toUpperCase()}
test('后台只接受本机产生的短期校验码',()=>{
 assert.equal(verifyTicket(otp(12),key,12),true);assert.equal(verifyTicket(otp(11),key,12),true);assert.equal(verifyTicket(otp(10),key,12),false);assert.equal(verifyTicket('',key,12),false);
});
async function client(t,db){let reads=0;const app=makeServer({key,origin,db,load:async file=>{reads++;return fs.readFileSync(path.join(__dirname,'../../examples/fixtures',file))}});await new Promise(ok=>app.listen(0,'127.0.0.1',ok));t.after(()=>app.close());const call=(p,payload,cookie='',site=origin)=>fetch('http://127.0.0.1:'+app.address().port+'/review-lab'+p,{method:payload?'POST':'GET',headers:{cookie,origin:site,'content-type':'application/json'},body:payload?JSON.stringify(payload):undefined});return {call,reads:()=>reads}}
test('匿名用户不能读教材或管理数据，跨站请求不执行',async t=>{
 const c=await client(t,async()=>{throw Error('数据库不该被访问')});
 assert.equal((await c.call('/book/im/index.html')).status,401);assert.equal(c.reads(),0);assert.equal((await c.call('/api/admin/list',{})).status,401);assert.equal((await c.call('/api/activate',{},'','https://other.invalid')).status,403);
 assert.equal((await c.call('/api/unbind',{})).status,404);
 const page=await (await c.call('/')).text();assert.ok(!/swaps_left|allowance|甲、乙|review-lab-private|LAB_SEAL|CLOUDBASE_APIKEY/.test(page));
});
test('学生响应字段、私有缓存前的授权、科目与绑定隔离',async t=>{
 let n=0;const c=await client(t,async (op,arg)=>{assert.ok(['activate','check'].includes(op));assert.ok(!arg.code); assert.ok(!arg.allowance);if(op==='check'){n++;if(arg.subject==='gyn')return {error:'subject'};if(n>3)return {error:'session'}}return {subject:'im',water:'A123·456B',slots:3,swaps_left:2,devices:[],note:'private'}});
 const res=await c.call('/api/activate',{code:'A'.repeat(24),device:'b'.repeat(64),allowance:99});const answer=await res.text();assert.ok(!/swaps|devices|private|allowance/.test(answer));assert.equal(res.status,200); const cookie=res.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);const read=p=>c.call('/book/'+p+'/index.html',null,cookie.split(';')[0]);
 assert.equal((await read('gyn')).status,403);assert.equal(c.reads(),0);
 for(let i=0;i<2;i++){const x=await read('im');assert.match(x.headers.get('cache-control'),/no-store/);assert.doesNotMatch(await x.text(),/rlWater|rlPause/)}assert.equal(c.reads(),1);assert.equal((await read('im')).status,401);assert.equal(n,4);
});
test('拒绝第四个浏览器时仅返回明确提示',async t=>{const {call}=await client(t,async()=>({error:'full'}));const res=await call('/api/activate',{code:'A'.repeat(24),device:'b'.repeat(64)});assert.equal((await res.json()).message,'设备授权已达上限，请联系管理员')});

test('分科入口不先查登录，单科 Cookie 不互相覆盖，过期短凭证静默续签',async t=>{
 const args=[];const c=await client(t,async(op,a)=>{args.push(a);return {subject:a.subject,card:'0123456789AB',water:'0123·89AB'}});
 const gate=await (await c.call('/book/gyn/index.html')).text();assert.match(gate,/data-subject="gyn"/);assert.doesNotMatch(gate,/id="data"|演示题/);assert.equal(args.length,0);
 const cookies=[];for(const sub of ['gyn','im']){
  const x=await c.call('/api/activate',{code:'A'.repeat(24),device:'d'.repeat(64),subject:sub});assert.equal(args.at(-1).subject,sub);
  const cookie=x.headers.get('set-cookie');assert.ok(cookie.startsWith('rlLearn_'+sub+'='));assert.match(cookie,/SameSite=Lax/);assert.ok(+cookie.match(/Max-Age=(\d+)/)[1]>2592000);cookies.push(cookie.split(';')[0]);
 }
 const asset='/book/gyn/text/1.js';await c.call(asset,null,cookies.join('; '));assert.equal(args.at(-1).fast_card,'0123456789AB');assert.equal(args.at(-1).sk,libHash(cookies[0]));
 const old=cookies[0].split('.').slice(0,2).join('.');const res=await c.call(asset,null,old);assert.equal(res.status,200);assert.ok(res.headers.get('set-cookie'));assert.equal(args.at(-1).fast_card,undefined);
 function libHash(c){return crypto.createHash('sha256').update(c.split('=')[1].split('.')[0]).digest('hex')}
});
test('版本和 ETag 必须在授权之后检查，撤销后不能用 304 读保护内容',async t=>{
 const hash=require('../../backend/functions/review-lab/core').hash;const data=Buffer.from('/* private */');const manifest=Buffer.from(JSON.stringify({subject:'gyn',files:{'text/1.js':hash(data)}}));
 const objects=new Map([[hash(data),data],[hash(manifest),manifest]]);let revoked=false,checks=0;
 const app=makeServer({key,origin,db:async()=>{checks++;return revoked?{error:'revoked'}:{subject:'gyn',version:hash(manifest)}},load:async k=>objects.get(k.split('/').pop())});
 await new Promise(ok=>app.listen(0,'127.0.0.1',ok));t.after(()=>app.close());const url='http://127.0.0.1:'+app.address().port+'/review-lab/book/gyn/text/1.js';
 const headers={cookie:`rlLearn_gyn=${'a'.repeat(64)}.${'f'.repeat(64)}`};const a=await fetch(url,{headers});assert.equal(await a.text(),data.toString());assert.match(a.headers.get('cache-control'),/private, no-cache/);
 headers['if-none-match']=a.headers.get('etag');assert.equal((await fetch(url,{headers})).status,304);revoked=true;assert.equal((await fetch(url,{headers})).status,403);assert.equal(checks,3);
});

test('模拟第31天重新打开与15分钟签名到期：一次授权，续签后正常读取；断网不删凭证',async t=>{
 const sessions=require('../../backend/functions/review-lab/sessions');let jar={},now=Date.now(),rows=[],fail=false;const orig=Date.now;
 Date.now=()=>now;t.after(()=>{Date.now=orig});
 const auth=sessions(key,k=>jar[k]?.value||'',(k,value,ttl)=>jar[k]={value,expires:now+ttl*1000},async(op,query)=>{rows.push(query);if(fail)throw Error('offline');return {card:'ABCDEF123456',subject:'gyn'}});
 auth.remember('rlLearn_gyn','a'.repeat(64)+'.'+'c'.repeat(64),'ABCDEF123456');const first=jar.rlLearn_gyn;
 now+=31*86400000;assert.ok(first.expires>now);await auth.check('gyn',{count:'yes'});assert.equal(rows.length,1);assert.equal(rows[0].fast_card,undefined);assert.ok(jar.rlLearn_gyn.expires>first.expires);
 await auth.check('gyn');assert.equal(rows[1].fast_card,'ABCDEF123456');const before=jar.rlLearn_gyn.value;now+=901000;fail=true;await assert.rejects(auth.check('gyn'),/offline/);assert.equal(jar.rlLearn_gyn.value,before);
 fail=false;await auth.check('gyn');assert.equal(rows[3].fast_card,undefined);assert.notEqual(jar.rlLearn_gyn.value,before);assert.equal(rows[3].sk,rows[0].sk);
});

test('管理员可调整新旧码浏览器名额，默认 3，不修改换绑余额，不允许学生提额',async t=>{
 const log=[];const c=await client(t,async(op,arg)=>{log.push([op,arg]);return {ok:true}});
 const staff='rlStaff='+'c'.repeat(64),id='12345678ABCD',edit={id,subject:'im',slots:5,allowance:77};
 assert.equal((await c.call('/api/admin/edit',edit)).status,401);
 assert.equal((await c.call('/api/edit',edit)).status,404);assert.equal(log.length,0);
 const issue=await c.call('/api/admin/issue',{rows:[{subject:'gyn'},{subject:'im',slots:6}]},staff);
 assert.equal(issue.status,200);assert.deepEqual(log[0][1].rows.map(r=>r.slots),[3,6]);
 assert.equal((await c.call('/api/admin/edit',edit,staff)).status,200);
 assert.equal(log[1][1].slots,5);assert.ok(!('allowance' in log[1][1]));
 for(const slots of [0,100,1.5,'4'])assert.equal((await c.call('/api/admin/edit',{...edit,slots},staff)).status,400);
 assert.equal(log.length,2);
});

test('两科激活、重试页面直接显示作者微信，不依赖展开帮助或新增网络请求',async t=>{
 const c=await client(t,async()=>{throw Error('offline')});
 for(const path of ['/','/book/im/index.html','/book/gyn/index.html']){
  const pages=[await c.call(path)];
  if(path!=='/')pages.push(await c.call(path,null,`rlLearn=${'a'.repeat(64)}.${'f'.repeat(64)}`));
  for(const r of pages){
   const html=await r.text(),line=html.slice(html.indexOf('id="error"'),html.indexOf('<details id="help"'));
   assert.ok(line.includes('如果打不开，请联系作者')&&line.includes('微信号')&&line.includes('demo_contact'));
   assert.equal(html.split('demo_contact').length,2);assert.doesNotMatch(line,/hidden|<a\b|<img\b/);
  }
 }
});

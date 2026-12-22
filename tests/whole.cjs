'use strict';
// Entirely local. Feed the real reviewed books into the normal request handler via RAM.
// One deterministic authorization stub in tests only. The PostgreSQL integration tests use admin-local.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),rl=require('node:readline');
const {makeServer}=require('../functions/review-lab/index'),lib=require('../functions/review-lab/core');
const origin='https://local-reading.test',root='/review-lab/',out={at:new Date().toISOString(),anonymous:0,crossSubject:0,authorized:0,omitted:0,ui:[]};
const get=async(server,k,token)=>fetch('http://127.0.0.1:'+server.address().port+root+'book/'+k,{headers:token?{cookie:`rlLearn=${token}.${'f'.repeat(64)}`}:{}});
(async()=>{
 let inventory;const files=new Map();for await(const row of rl.createInterface({input:process.stdin,crlfDelay:Infinity})){if(!inventory){inventory=JSON.parse(row);continue}const [k,v]=row.split(' ');files.set(k,Buffer.from(v,'base64'))}
 let loaded=0,grant=true;const tokens={im:lib.random(),gyn:lib.random(),gyn2:lib.random(),all:lib.random()};
 const extra=process.env.BOOK_CODE,extras={};
 if(lib.dynamicSubject(extra)){tokens[extra]=lib.random();extras[extra]='本机测试'}
 const server=makeServer({catalog:async()=>({subjects:extras}),key:Buffer.from(lib.random(),'hex'),origin,inventory,load:async name=>{loaded++;return files.get(name)},db:async(op,arg)=>{
  const subject=Object.keys(tokens).find(k=>lib.hash(tokens[k])===arg.sk);if(!grant||op!=='check'||!subject)return {error:'session'};
  if(arg.subject&&!lib.covers(subject,arg.subject))return {error:'subject'};
  return {label:'本机测试',subject,slots:3};
 }});await new Promise(done=>server.listen(0,'127.0.0.1',done));
 try{
  for(const [name,data] of files){
   const subject=name.split('/')[0];const before=loaded;
   const deny=await get(server,name);assert.equal(deny.status,401,name);const buf=await deny.text();assert.ok(!buf.includes('id="data"')&&!buf.includes('StudyUnit(')&&!buf.includes('gynPart('));out.anonymous++;
   const wrong=await get(server,name,tokens[subject==='im'||subject==='gyn2'?'gyn':'im']);assert.equal(wrong.status,403,name);await wrong.arrayBuffer();out.crossSubject++;
   if(subject==='gyn2'||lib.dynamicSubject(subject)){const dual=await get(server,name,tokens.all);assert.equal(dual.status,403,name);await dual.arrayBuffer()}
   assert.equal(before,loaded);const yes=await get(server,name,tokens[subject]);assert.equal(yes.status,200,name);assert.ok(yes.headers.get('cache-control').includes(name.endsWith('.html')?'no-store':'private, no-cache'));
   if(name.endsWith('.html')){const html=await yes.text();assert.match(html,/<script nonce=".+?">/);assert.ok(!html.includes('read.html'));assert.doesNotMatch(html,/rlWater|rlPause|setInterval\(stamp/)}else assert.ok(data.equals(Buffer.from(await yes.arrayBuffer())));
   out.authorized++;
  }
  for(const name of ['im/read.html','gyn/read.html','gyn2/read.html']){const r=await get(server,name,tokens.all);assert.equal(r.status,404);await r.arrayBuffer();out.omitted++}
  assert.equal(out.anonymous,files.size);console.log('本机文件覆盖检查',out);
  const {chromium,webkit}=require('playwright');
  for(const [browserName,engine,opts] of [['Chrome',chromium,{}],['WebKit',webkit,{}]]){
   const b=await engine.launch({headless:true,...(engine.name()==='chromium'&&process.env.REVIEW_CHROMIUM?{executablePath:process.env.REVIEW_CHROMIUM}:{}),...opts});try{
    for(const sub of new Set([...files.keys()].map(k=>k.split('/')[0]))){
     grant=true;const ctx=await b.newContext({viewport:{width:browserName==='Chrome'?390:820,height:900},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'zh-CN',serviceWorkers:'block'});
     const errors=[];let allowed=false;await ctx.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());if(u.origin!==origin||!u.pathname.startsWith(root)){errors.push('external request');return route.abort()}
      const h={origin,'content-type':'application/json'};if(allowed)h.cookie=`rlLearn=${tokens[sub]}.${'f'.repeat(64)}`;
      const resp=await fetch('http://127.0.0.1:'+server.address().port+u.pathname,{method:req.method(),headers:h,body:req.postDataBuffer()||undefined});const headers=Object.fromEntries(resp.headers.entries());delete headers['transfer-encoding'];delete headers['connection'];delete headers['content-encoding'];delete headers['content-length'];
      await route.fulfill({status:resp.status,headers,body:Buffer.from(await resp.arrayBuffer())});
     });
     const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message.slice(0,90)));p.on('console',msg=>{if(msg.type()==='error'&&/Content Security Policy|violates|Refused/.test(msg.text()))errors.push(msg.text().slice(0,90))});p.setDefaultTimeout(4700);
     const one=s=>p.locator(s+':visible').first(),click=async s=>{let x=one(s);await x.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await x.click()};
     const url=origin+root+'book/'+sub+'/index.html';await p.goto(url);await one('#activate').waitFor();assert.equal(await p.locator('#data').count(),0);
     const gyn=(sub===extra?process.env.BOOK_LAYOUT:sub)!=='im';
     const storage=sub===extra?process.env.BOOK_STORAGE:{gyn:'gyn.final.expanded.v1',gyn2:'gyn2.final.expanded.v1',im:'im-final-ipad-v1'}[sub];
     // Seed a real ID plus an ID absent from this version. Use isolated browser storage only.
     const data=JSON.parse(/<script\b[^>]*\bid="data"[^>]*>([\s\S]*?)<\/script>/.exec(files.get(sub+'/index.html').toString())[1]);
     const first=Object.keys(data.q)[0],question=data.q[first],marker='e'.repeat(64);
     const other=sub==='gyn'?'im-final-ipad-v1':'gyn.final.expanded.v1';
     const seed=gyn
       ?{q:{[first]:{fav:true,pick:question.a,first:question.a,later:true,history:[question.a.repeat(2)]},Q99999999:{fav:true,pick:'C'}},
         g:{['done'+question.g]:true},last:first,queue:[first]}
       :{v:1,ans:{[first]:question.a,99999999:'C'},fav:{[first]:1,99999999:1},hist:{[first]:1},master:{[first]:1},later:{[first]:1},read:Number(question.i),done:{[question.i]:1}};
     await p.evaluate(([key,data,other,marker])=>{localStorage.setItem(key,JSON.stringify(data));localStorage.setItem(other,'untouched');localStorage.setItem('rl-browser-v1',marker)},[storage,seed,other,marker]);
     allowed=true;await p.goto(url);await one('.hero').waitFor();assert.equal(await p.locator('#rlWater,#rlPause').count(),0);
     const verifyProgress=async()=>{
       const state=await p.evaluate(([key,other])=>[JSON.parse(localStorage.getItem(key)),localStorage.getItem(other),localStorage.getItem('rl-browser-v1')],[storage,other]);
       assert.equal(state[1],'untouched');assert.equal(state[2],marker);
       return state[0];
     };
     assert.partialDeepStrictEqual(await verifyProgress(),seed);
     if(!gyn)await click('.hero button[data-act=start]');else{await click('a[href="#tier-A"]');await click('button[data-act="run:A"]')}
     await click('button.opt');await one('details.solution[open]').waitFor();
     if(gyn){await click('a[href^="#page-"]');await p.waitForFunction(()=>[...document.querySelectorAll('main img')].some(i=>i.naturalWidth>0))}
     else{const page=Object.keys(data.p).find(k=>/^p[0-9]+$/.test(k));assert.ok(page);await p.goto(url+'#'+page);await p.reload();await p.waitForFunction(()=>document.querySelector('.zoom img')?.naturalWidth>0)}
     const saved=await verifyProgress();
     await p.goto('about:blank');await p.goto(url);await one('.hero').waitFor();assert.deepEqual(await verifyProgress(),saved);
     if(gyn)assert.deepEqual(saved.q.Q99999999,seed.q.Q99999999);else{assert.equal(saved.ans['99999999'],'C');assert.equal(saved.fav['99999999'],1)}
     assert.deepEqual(errors,[]);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=1));
     grant=false;await p.reload();await one('#activate').waitFor();assert.equal(await p.locator('#data').count(),0);out.ui.push({browserName,sub,loginWall:true,study:true,analysis:true,image:true,retiredRecordsKept:true,savedAfterReopen:true,otherCourseUnchanged:true,browserMarkerUnchanged:true,denyAfterRevocation:true});console.log('本机浏览器已通过',browserName,sub);await ctx.close();
    }
   }finally{await b.close()}
  }
  if(!process.env.CANDIDATE)console.log(JSON.stringify(out));
 }finally{server.closeAllConnections();server.close()}
})().catch(e=>{console.error(e.message.slice(0,390),e.stack.split('\n').filter(l=>l.includes('whole.cjs')).slice(-2));process.exitCode=1});

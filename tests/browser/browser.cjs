'use strict';
const { chromium,webkit }=require('playwright');
const assert=require('node:assert/strict');
const {startDemo}=require('../../examples/local.cjs');
const fs=require('node:fs');
const subject='d123456abcdef';
const lesson={code:subject,name:'星空练习',html:`<!doctype html><html><body><button id="save">选择</button><script>let b=document.querySelector('#save');b.textContent=localStorage.getItem('q')||'选择';b.onclick=()=>{localStorage.setItem('q','正确');b.textContent='正确'}</script></body></html>`};
async function run(engine){
 const demo=await startDemo([lesson]);let browser;
 try{
  browser=await engine.launch(engine===chromium?{executablePath:process.env.REVIEW_CHROMIUM||undefined}:{});
  const base=demo.base,origin=new URL(base).origin;
  const page=await browser.newPage({viewport:{width:1060,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6500);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.goto(base+'admin');await page.fill('#ticket',demo.ticket());await page.press('#ticket','Enter');await page.waitForSelector('#desk');
  const issue=await page.request.post(base+'api/admin/issue',{headers:{origin},data:{rows:[{subject}]}});
  assert.equal(issue.status(),200);const [card]=(await issue.json()).codes;
  const url=base+'book/'+subject+'/index.html';await page.goto(url);await page.waitForSelector('#activate');
  if(process.argv[2]&&engine===chromium)await page.screenshot({path:process.argv[2]});
  await page.fill('#code',card.code);await page.fill('#nickname','23临床示例');await page.click('#activate button[type=submit]');
  const q=page.frameLocator('iframe').locator('#save');await q.click();await page.waitForFunction(()=>localStorage.getItem('studyleaf.page.d123456abcdef')?.includes('正确'));
  await page.reload();assert.equal(await q.innerText(),'正确');assert.equal(await page.locator('#who,[data-water]').count(),0);
  const v2={...lesson,html:lesson.html.replace('<body>','<body><p>更新内容</p>')};await demo.install(v2);await page.reload();assert.equal(await page.frameLocator('iframe').locator('p').innerText(),'更新内容');assert.equal(await q.innerText(),'正确');
  await demo.install(lesson);await page.reload();assert.equal(await q.innerText(),'正确');assert.equal(await page.frameLocator('iframe').locator('p').count(),0);
  const list=await page.request.post(base+'api/admin/list',{headers:{origin},data:{query:card.id}});assert.equal((await list.json()).rows[0].devices.length,1);
  for(let n=2;n<=4;n++){
   const other=await browser.newPage();other.setDefaultTimeout(6000);await other.goto(url);
   await other.fill('#code',card.code);await other.fill('#nickname','23临床模拟');await other.click('#activate button[type=submit]');
   if(n<4)await other.frameLocator('iframe').locator('#save').waitFor();
   else {await other.waitForFunction(()=>document.querySelector('#error')?.textContent.includes('上限'));assert.equal(await other.locator('iframe').count(),0)}
   await other.close();
  }
  assert.deepEqual(errors,[]);console.log(engine.name(),'管理员、动态科目、页面激活、会话、进度、更新、回滚、三席及第四浏览器拒绝通过');
 }finally{await browser?.close();await demo.close()}
}
(async()=>{for(const engine of [chromium,webkit])await run(engine)})().catch(e=>{console.error(e);process.exitCode=1});

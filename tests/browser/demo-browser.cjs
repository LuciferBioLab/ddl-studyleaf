'use strict';
// End-to-end loopback test, with the same SQL and HTTP handler used by the demo.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit}=require('playwright');
const {start}=require('../../apps/demo/server.cjs');
async function check(engine){
  const d=await start(0);
  let b;
  try {
    b=await engine.launch(engine===chromium?{executablePath:process.env.REVIEW_CHROMIUM||undefined}:{});
    const base=d.origin+'/review-lab/';
    const photo=async (p,k)=>{
      if(process.argv[2]&&engine===chromium){
        const opts=k==='dashboard'?{clip:{x:0,y:0,width:1180,height:680}}:{fullPage:true};
        await p.screenshot({path:path.join(process.argv[2],k+'.png'),...opts});
      }
    };
    const p=await b.newPage({locale:'zh-CN',viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    p.setDefaultTimeout(6000);
    const errors=[],requests=[];
    p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(r.url()));
    await p.goto(base+'book/im/index.html');await p.locator('#code:visible').waitFor();
    await photo(p,'gate');
    await p.fill('#code',d.codes.find(x=>x.subject==='im').code);
    await p.click('#activate button');await p.locator('#opts button').nth(1).waitFor();
    const n=requests.length;
    await p.locator('#opts button').nth(1).click();await p.locator('#why:visible').waitFor();
    assert.match(await p.innerText('#why'),/答对了/);assert.equal(requests.length,n);
    await p.click('#pic');await p.waitForFunction(()=>document.querySelector('#img img')?.naturalWidth>0);
    await photo(p,'lesson');
    await p.reload();await p.waitForSelector('#why:visible');assert.match(await p.innerText('#why'),/答对了/);
    assert.equal(requests.filter(x=>x.endsWith('/api/activate')).length,1);
    assert.ok(requests.every(x=>new URL(x).origin===d.origin));
    const admin=await b.newPage({locale:'zh-CN',viewport:{width:1180,height:825}});
    admin.setDefaultTimeout(6000);admin.on('pageerror',e=>errors.push(e.message));
    await admin.goto(base+'admin');await admin.fill('#ticket',d.ticket());await admin.click('#login button');
    await admin.waitForSelector('#desk:visible');await admin.waitForFunction(()=>document.querySelector('#total').textContent==='2');
    await admin.click('#create summary');assert.equal(await admin.inputValue('#slots'),'3');
    await photo(admin,'dashboard');assert.deepEqual(errors,[]);
    console.log(engine.name(),'本机激活、答题无请求、插图、复访、进度与管理员登录通过。');
  } finally {if(b)await b.close();await d.close()}
}
(async()=>{for(const e of [chromium,webkit])await check(e)})().catch(e=>{console.error(e);process.exitCode=1});

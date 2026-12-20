// Real template with intercepted requests on .invalid; never contacts a hosted page.
'use strict';
const {chromium,webkit}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const read=k=>fs.readFileSync(path.join(__dirname,'../../backend/functions/review-lab',k),'utf8');
async function run(engine,width,height,sub,allowCopy){
 const b=await engine.launch(engine===chromium?{executablePath:process.env.REVIEW_CHROMIUM || undefined}:{});
 try{
  const mobile=width<1000,p=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN',serviceWorkers:'block'});
  const origin='https://study.invalid',url=origin+'/review-lab/book/'+sub+'/index.html',calls=[],errors=[];
  const body=read('student.html').replace('/*UI*/',()=>read('ui.css')).replace('data-subject=""',`data-subject="${sub}"`).replace('内科学　·　妇产科学',sub==='im'?'内科学':'妇产科学').replace(/<div id="portal".*?<\/div><\/div>/,'');
  await p.addInitScript(yes=>Object.defineProperty(navigator,'clipboard',{value:yes?{writeText:async s=>{window.copied=s}}:undefined}),allowCopy);
  p.setDefaultTimeout(3500);p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{const u=r.request().url();calls.push(u);
   if(u===url)return r.fulfill({status:401,contentType:'text/html;charset=UTF-8',body});
   if(u===origin+'/review-lab/api/activate')return r.fulfill({status:401,json:{error:'code',message:'请检查激活码'}});
   return r.abort();
  });
  await p.goto(url);await p.locator('#code:visible').waitFor();assert.equal(await p.locator('.author strong:visible').innerText(),'demo_contact');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.equal(await p.locator('.author strong').evaluate(e=>{const s=getComputedStyle(e);return s.userSelect||s.webkitUserSelect}),'all');
  assert.ok(await p.locator('#copyWx').isVisible());
  if(process.argv[2])await p.screenshot({path:path.join(process.argv[2],`gate-${width}.png`),fullPage:true});
  await p.click('#copyWx');await p.waitForFunction(()=>document.querySelector('#copyWx').innerText.includes('已复制')||document.querySelector('#copyWx').innerText.includes('长按'));
  assert.equal(await p.evaluate(()=>window.copied||String(getSelection())),'demo_contact');assert.deepEqual(calls,[url]);
  await p.fill('#code','test');await p.click('#activate button');await p.locator('#error:visible').waitFor();assert.equal(calls.length,2);assert.ok(await p.locator('#activate button').isEnabled());
  assert.ok(await p.locator('.author strong').isVisible());assert.equal(await p.locator('#data').count(),0);assert.deepEqual(errors,[]);
  console.log(engine.name(),width,sub,'无溢出；激活前仅首页，复制不请求网络；校验失败后可立即重试。');
 }finally{await b.close()}
}
(async()=>{for(const args of [[chromium,390,844,'im',true],[webkit,320,640,'gyn',false],[webkit,820,1060,'im',true],[chromium,1366,768,'gyn',false]])await run(...args)})().catch(e=>{console.error(e);process.exitCode=1});

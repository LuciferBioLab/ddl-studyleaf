// UI regression test: local template and synthetic grants only. No network or credentials.
'use strict';
const {chromium,webkit}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const load=k=>fs.readFileSync(__dirname+'/../../backend/functions/review-lab/'+k,'utf8');
const html=load('admin.html').replace('/*UI*/',()=>load('ui.css')).replace('/*CSV*/',()=>load('csv.js'));
async function run(engine){
 const b=await engine.launch(engine===chromium?{executablePath:process.env.REVIEW_CHROMIUM || undefined}:{});
 try{
  const p=await b.newPage({locale:'zh-CN',serviceWorkers:'block'}),errors=[],edits=[],issues=[];
  const row={id:'123456789ABC',subject:'im',note:'样本',until_at:'2099-12-31T14:50:00.123+00:00',state:'active',slots:3,swaps_left:2,devices:[{id:'001',label:'电脑'},{id:'002',label:'平板'}]};
  p.setDefaultTimeout(4500);p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());if(u.origin!=='https://admin.invalid')return r.abort();
   if(u.pathname==='/review-lab/admin')return r.fulfill({contentType:'text/html;charset=UTF-8',body:html});
   const action=u.pathname.split('/').pop();
   if(action==='list')return r.fulfill({json:{rows:[row],recent:[]}});
   if(action==='edit'){const v=r.request().postDataJSON();edits.push(v);row.slots=v.slots;return r.fulfill({json:{ok:true}})}
   if(action==='issue'){const {rows}=r.request().postDataJSON();issues.push(rows);return r.fulfill({json:{codes:rows.map(x=>({...x,id:'test',code:'test'}))}})}
   errors.push(action);return r.abort();
  });
  await p.goto('https://admin.invalid/review-lab/admin');await p.click('#rows summary');
  const slots=p.locator('#rows input[type=number]').first(),save=p.getByRole('button',{name:'保存修改'});
  assert.equal(await slots.inputValue(),'3');await slots.fill('1');await save.click();await p.locator('#message').filter({hasText:'请先选择要解绑'}).waitFor();assert.equal(edits.length,0);
  await slots.fill('5');await save.click();await p.locator('#rows summary').filter({hasText:'绑定 2/5'}).waitFor();
  assert.deepEqual(edits,[{id:row.id,subject:'im',note:'样本',slots:5,until:'2099-12-31T14:50:00.123Z'}]);
  await p.click('#create summary');assert.equal(await p.inputValue('#slots'),'3');await p.fill('#slots','7');await p.click('#issue button');await p.waitForSelector('#new');
  assert.equal(issues[0][0].slots,7);assert.equal(await p.inputValue('#slots'),'3');await p.click('#erase');
  await p.setInputFiles('#inCsv',{name:'sample.csv',mimeType:'text/csv',buffer:Buffer.from('备注,科目,有效至,名额\n甲,内科学,,\n乙,妇产科学,,12\n')});
  await p.waitForSelector('#new');assert.deepEqual(issues[1].map(r=>r.slots),[3,12]);assert.deepEqual(errors,[]);
  console.log(engine.name(),'发码 3→7，重置默认 3；编辑 3→5，保留精确期限；禁止少于绑定数；CSV 3/12。');
 }finally{await b.close()}
}
(async()=>{for(const engine of [chromium,webkit])await run(engine)})().catch(e=>{console.error(e);process.exitCode=1});

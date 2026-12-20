// Exercise the exact entry ZIP and the matching study page, with synthetic local data only.
// All navigation is fulfilled in memory. No share, cloud, or student account is contacted.
'use strict';
const fs = require('node:fs'), assert = require('node:assert/strict');
const {chromium, webkit} = require('playwright');
const books = JSON.parse(fs.readFileSync(0, 'utf8'));
const fixtures = {
  gyn: {q:{Q001:{fav:true,pick:'B',first:'A',history:['AC','DA'],later:true,done:true,seen:true}},g:{'lastGYN-001':true,'weakGYN-001':true},queue:['Q001','Q002'],last:'Q001',size:19,mode:'light'},
  im: {v:1,ans:{1:'B',2:'C'},hist:{1:1},fav:{2:1},master:{1:1},later:{2:1},done:{1:1},read:2,last:{list:[1,2],idx:1,key:'all',picks:{1:'B'},fast:false},size:2,mode:'dark',d:2}
};
async function run(engine, viewport) {
  const b = await engine.launch(engine===chromium?{executablePath:process.env.REVIEW_CHROMIUM || undefined}:{});
  try {
    const c = await b.newContext({viewport,serviceWorkers:'block',acceptDownloads:true,isMobile:true,hasTouch:true});
    c.setDefaultTimeout(5500);
    const pages = new Map(), unexpected = [], errors = [], report = [];
    for(const [s,book] of Object.entries(books)) {
      pages.set('https://entry.invalid/'+s,book.entry);
      pages.set(book.url,book.study);
    }
    await c.route('**/*',r=>{
      const u=r.request().url().split('#')[0];
      if(!pages.has(u) || r.request().method()!=='GET') {unexpected.push(new URL(u).pathname); return r.abort()}
      return r.fulfill({contentType:'text/html; charset=utf-8',body:pages.get(u)});
    });
    const marker='c'.repeat(64), stored={};
    for(const s of ['gyn','im']) {
      const {key,url,count} = books[s], data=fixtures[s], p=await c.newPage();
      p.on('pageerror',e=>errors.push(e.name));
      p.on('dialog',d=>d.type()==='confirm'?d.accept():d.dismiss());
      await p.goto('https://entry.invalid/'+s);
      assert.equal(await p.locator('#go').getAttribute('href'),url);
      assert.equal(await p.locator('#data,script[src],img,form').count(),0);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,data]);
      await p.locator('#export summary').click();
      const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#save').click()]);
      const buffer = fs.readFileSync(await dl.path());
      assert.deepEqual(JSON.parse(buffer),s==='im'?{course:'im-final-ipad',data}:data);
      await p.click('#go'); await p.waitForURL(u=>u.href.split('#')[0]===url); assert.equal(c.pages().length,1);
      assert.equal(await p.locator('#data').evaluate(e=>Object.keys(JSON.parse(e.textContent).q).length),count);
      await p.evaluate(v=>localStorage.setItem('rl-browser-v1',v),marker);
      await p.locator(s==='im'?'#import':'#importer').setInputFiles({name:'progress.json',mimeType:'application/json',buffer});
      await p.waitForFunction(k=>{const x=JSON.parse(localStorage.getItem(k));return x?.q?.Q001?.fav || x?.fav?.[2]===1},key);
      await p.reload();
      const value=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
      assert.partialDeepStrictEqual(value,data);
      await p.close();stored[key]=value;
      // Keep this context and the exact URL: close, replace HTML only, reopen, then roll back.
      assert.ok(books[s].updated && books[s].updated!==books[s].study,'Missing distinct HTML-only revision');
      for(const html of [books[s].updated,books[s].study]){
        pages.set(url,html);
        const next=await c.newPage();await next.goto(url);await next.locator('main .hero').first().waitFor();
        assert.equal(await next.locator('meta[name=revision-test]').count(),html===books[s].updated?1:0);
        const actual=await next.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,JSON.parse(localStorage.getItem(k))])),Object.keys(stored));
        assert.deepEqual(actual,stored);
        assert.equal(await next.evaluate(()=>localStorage.getItem('rl-browser-v1')),marker);
        await next.close();
      }
      report.push({engine:engine.name(),viewport,subject:s,count,export:true,importAndReload:true,sameWindow:true,
                   sameBrowserHtmlReplacement:true,rollback:true,progressUnchanged:true,browserMarkerUnchanged:true});
    }
    assert.deepEqual(unexpected,[]); assert.deepEqual(errors,[]); return report;
  } finally {await b.close()}
}
(async()=>console.log(JSON.stringify([...(await run(chromium,{width:390,height:844})),...(await run(webkit,{width:820,height:1060}))])))().catch(e=>{console.error(e);process.exitCode=1});

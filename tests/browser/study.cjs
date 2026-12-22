'use strict';
const {chromium, webkit} = require('playwright');
const assert = require('node:assert/strict');
const url = 'https://study.invalid/index.html';
const path = require('node:path');
const fs = require('node:fs/promises');

async function check(engine, width) {
  const browser = await engine.launch(engine === chromium ? {executablePath:process.env.REVIEW_CHROMIUM || undefined} : {});
  try {
    const p = await browser.newPage({locale:'zh-CN',timezoneId:'Asia/Shanghai',viewport:{width,height:920}});
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.route('**/*', r => {
      if (r.request().url() === url) return r.fulfill({path:path.resolve(__dirname,'../../apps/study/index.html'),contentType:'text/html;charset=utf-8'});
      errors.push(r.request().url());
      return r.abort();
    });
    await p.clock.setFixedTime(new Date('2026-05-20T06:00:00Z'));
    await p.goto(url);
    await p.locator('#cover').evaluate(el => el.decode());
    assert.ok(await p.locator('#cover').isVisible());
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    if (process.argv[2]) await p.screenshot({path:path.join(process.argv[2],'home-'+width+'.png'),fullPage:true});
    await p.click('#toggleCover');
    assert.ok(await p.locator('#cover').isHidden());
    await p.click('#toggleCover');
    assert.ok(await p.locator('#cover').isVisible());
    await p.click('#toggleCover');
    const text = s => p.locator(s).innerText();
    const pick = i => p.locator('#choices button').nth(i).click();
    await p.fill('#exam','2026-05-23');await p.dispatchEvent('#exam','change');
    assert.equal(await text('#days'),'距考试 3 天');
    assert.match(await text('#plan'),/建议练 2 题/);
    await pick(0);
    assert.equal(await text('#review span'),'1');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    if (process.argv[2] && engine === chromium)
      await p.screenshot({path:path.join(process.argv[2],'study.png'),fullPage:true});
    await p.click('#next');
    await pick(0);
    await p.click('#flag');
    assert.equal(await text('#review span'),'2');
    const [download] = await Promise.all([p.waitForEvent('download'),p.click('#download')]);
    const buffer = await fs.readFile(await download.path());
    assert.equal(JSON.parse(buffer).records.S02.flag,true);
    await p.reload();
    assert.equal(await text('#review span'),'2');
    await p.click('#review');
    await pick(1);
    assert.equal(await text('#review span'),'1');
    assert.equal(await text('#first'),'首次答对 1 题');
    await p.click('#next');
    await pick(0);
    await p.click('#flag');
    assert.equal(await text('#review span'),'0');
    await p.click('#next');
    assert.equal(await text('#next'),'继续做新题');
    await p.fill('#exam','2026-05-20');await p.dispatchEvent('#exam','change');
    assert.equal(await text('#days'),'今天考试');
    await p.fill('#exam','2026-05-19');await p.dispatchEvent('#exam','change');
    assert.equal(await text('#days'),'考试日期已过');
    const load = async (bytes,type) => {
      const event = p.waitForEvent('dialog');
      const loading = p.setInputFiles('#file',{name:'进度.json',mimeType:'application/json',buffer:bytes});
      const dialog = await event;
      assert.equal(dialog.type(),type);
      await dialog.accept();
      await loading;
    };
    await load(Buffer.from('{}'),'alert');
    assert.equal(await text('#review span'),'0');
    await load(buffer,'confirm');
    await p.waitForFunction(()=>document.querySelector('#review span').textContent==='2');
    assert.equal(await text('#days'),'距考试 3 天');
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,'倒计时、重练、首次成绩、导入导出及无外部请求验证通过');
  } finally {await browser.close();}
}
(async()=>{await check(chromium,1100);await check(webkit,360)})().catch(e=>{console.error(e);process.exitCode=1});

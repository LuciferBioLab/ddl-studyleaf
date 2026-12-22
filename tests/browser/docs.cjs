'use strict';
const { chromium, webkit } = require('playwright');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const server = require('../../tools/build/serve.cjs');
const fs = require('node:fs');
const offline = pathToFileURL('dist/downloads/DDL-StudyLeaf-Guide.html').href;
async function run(engine, prefix) {
  const http = server(prefix);
  await new Promise((ok) => http.listen(0, '127.0.0.1', ok));
  const root = 'http://127.0.0.1:' + http.address().port + prefix;
  let b;
  try {
    b = await engine.launch(engine===chromium?{executablePath:process.env.REVIEW_CHROMIUM||undefined}:{});
    const p = await b.newPage();
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await p.route(/^https?:/, (r) => (r.request().url().startsWith(root) ? r.continue() : r.abort()));
    for (const width of [375, 390, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      for (const route of ['', 'guide/', 'guide/campus-network/', 'guide/budget/', 'downloads/']) {
        await p.goto(root + route);
        assert(
          await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          width + ': ' + route,
        );
        assert(
          await p.evaluate(() =>
            [...document.querySelectorAll('img[src]')].every(
              (i) => i.loading === 'lazy' || i.naturalWidth > 0,
            ),
          ),
        );
        if (route === 'guide/campus-network/') {
          await p.reload();
          assert.match(await p.innerText('h1'), /37/);
          if (width < 821) {
            await p.click('#menu');
            assert(await p.isVisible('aside'));
            await p.keyboard.press('Escape');
          }
        }
        if (
          process.env.SCREENSHOTS &&
          [390, 1440].includes(width) &&
          ['', 'guide/campus-network/'].includes(route)
        ) {
          await p.screenshot({
            path: process.env.SCREENSHOTS + '/' + (route ? 'campus' : 'home') + width + '.png',
          });
        }
      }
    }
    await p.goto(root + 'guide/first-page/');
    await p.click('.copy');
    await p.waitForFunction(() => document.querySelector('.copy').innerText !== '复制');
    await p.click('#theme');
    assert(await p.isVisible('body.dark'));
    await p.click('#find');
    await p.fill('#query', '第 37 个');
    await p.click('#results a[href$="campus-network/"]');
    await p.waitForURL(root + 'guide/campus-network/');
    await p.goto(root + 'study/');
    await p.waitForSelector('#toggleCover');
    await p.goto(root + 'downloads/');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[download]')]);
    assert(fs.readFileSync(await dl.path()).equals(fs.readFileSync('apps/study/index.html')));
    await p.goto(offline);
    await p.click('#find');
    await p.fill('#query', '尽量白嫖');
    await p.click('#results a[href="#budget"]');
    await p.waitForURL(offline + '#budget');
    assert.match(await p.innerText('#calc output'), /1\.20 GB/);
    await p.fill('input[name=days]', '7');
    assert.match(await p.innerText('#calc output'), /3\.22 GB/);
    await p.fill('input[name=hit]', '0');
    assert.match(await p.innerText('#calc output'), /8\.40 GB/);
    assert.equal(await p.locator('article').count(), 40);
    for (const id of ['start', 'cloud', 'restore', 'support']) {
      assert.equal(await p.locator('article#ref-' + id).count(), 1);
    }
    assert(
      await p.evaluate(() =>
        [...document.querySelectorAll('img[src]')].every((i) => i.naturalWidth > 0),
      ),
    );
    assert.deepEqual(errors, []);
    console.log(engine.name(), prefix, '5 种视口、导航、下载、离线搜索和用量计算通过');
  } finally {
    await b?.close();
    http.closeAllConnections();
    http.close();
  }
}
(async () => {
  await run(chromium, '/ddl-studyleaf/');
  await run(webkit, '/');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

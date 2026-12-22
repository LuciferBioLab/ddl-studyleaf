'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { hash, subjects, random } = require('../functions/review-lab/core');
const { makeServer } = require('../functions/review-lab/index');
const manifest = require('../functions/review-lab/manifest.json');

test('开源包：激活页没有写死的个人联系方式', () => {
  const html = fs.readFileSync(path.join(__dirname, '../functions/review-lab/student.html'), 'utf8');
  assert.equal(/微信号|<span>QQ<\/span>|id="wx"|copyWx/.test(html), false);
  assert.match(html, /请联系课程管理员/);
});

test('开源包：每个内置科目的演示文件均与清单匹配', () => {
  for (const sub of Object.keys(subjects)) {
    for (const file of ['index.html', 'pages/demo.png', 'text/1.js']) {
      const key = `${sub}/${file}`;
      const buf = fs.readFileSync(path.join(__dirname, '../fixtures', key));
      assert.equal(hash(buf), manifest.files[key], key);
    }
  }
});

test('普通服务仍要求 HTTPS；本机演示需要显式启用', () => {
  const key = Buffer.from(random(), 'hex');
  for (const origin of [undefined, 'http://127.0.0.1:3000', 'http://example.invalid']) {
    assert.throws(() => makeServer({key, origin}), /server configuration/);
  }
  const local = makeServer({key, localDemo: true});
  local.close();
});

test('本机演示：登录、发码、激活、读取演示资料、撤销', async t => {
  const { startDemo } = require('../examples/local.cjs');
  const demo = await startDemo();
  t.after(() => demo.close());
  const { base } = demo;
  const origin = new URL(base).origin;
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/review-lab\/$/);
  const post = (op, data, cookie = '', from = origin) => fetch(base + 'api/' + op, {
    method: 'POST', headers: {origin: from, cookie, 'content-type': 'application/json'},
    body: JSON.stringify(data)
  });
  const cookieOf = r => r.headers.get('set-cookie').split(';')[0];
  const ticket = demo.ticket();
  assert.equal((await post('admin/login', {ticket}, '', 'https://elsewhere.invalid')).status, 403);
  const login = await post('admin/login', {ticket});
  assert.equal(login.status, 200);
  const staff = cookieOf(login);
  assert.equal((await post('admin/login', {ticket})).status, 401);
  const cards = await post('admin/issue', {rows: [{subject: 'im'}]}, staff);
  assert.equal(cards.status, 200);
  const [card] = (await cards.json()).codes;
  const activation = await post('activate', {
    subject: 'im', device: random(), nickname: '23临床示例', code: card.code
  });
  assert.equal(activation.status, 200);
  const headers = {cookie: cookieOf(activation)};
  const read = () => fetch(base + 'book/im/index.html', {headers});
  assert.match(await (await read()).text(), /以下是操作演示/);
  assert.equal((await post('admin/revoke', {id: card.id}, staff)).status, 200);
  assert.notEqual((await read()).status, 200);
});

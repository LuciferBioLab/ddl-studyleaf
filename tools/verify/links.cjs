'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const md = require('markdown-it')();
const nav = JSON.parse(fs.readFileSync('docs/navigation.json', 'utf8'));
const read = (f) => fs.readFileSync(f, 'utf8');
const list = (dir) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name).split(path.sep).join('/'));
const external = new Set();
let count = 0;
assert.equal(nav.length, 24);
assert.equal(new Set(nav.map((e) => e.id)).size, 24);
assert.equal(new Set(nav.map((e) => e.group)).size, 6);
for (const { id, path: src, source } of nav) {
  assert(fs.existsSync(source) && fs.existsSync('dist/guide/' + id + '/index.html'), id);
  const doc = read(src);
  assert(doc.includes('```'), src + ' 缺少代码');
  if (['first-page', 'records', 'rate-limit', 'budget'].includes(id)) {
    for (const [, lang, code] of doc.matchAll(/```(\w+)\n([\s\S]*?)\n```/g)) {
      if (!['python', 'sql', 'js', 'html'].includes(lang) || (id === 'budget' && lang === 'js'))
        continue;
      const origin = lang === 'sql' ? 'db/02-api.sql' : source;
      assert(read(origin).includes(code.trim()), src + ' 与 ' + origin + ' 不一致');
    }
  }
}
function check(file, href) {
  if (!href || href.startsWith('data:')) return;
  if (/^https?:/.test(href)) {
    assert(!/127\.0\.0\.1|localhost|\.invalid\b/.test(href), file + ' ' + href);
    external.add(href);
    return;
  }
  const [target, anchor] = decodeURI(href).split('#');
  const dest = target ? path.join(path.dirname(file), target) : file;
  assert(!target.startsWith('/') && fs.existsSync(dest), file + ' → ' + href);
  if (anchor && file.startsWith('dist/'))
    assert(read(dest).includes('id="' + anchor + '"'), file + ' → ' + href);
  count++;
}
for (const f of [...list('docs'), ...fs.readdirSync('.')].filter((f) => f.endsWith('.md'))) {
  for (const token of md.parse(read(f), {}))
    for (const child of token.children || []) {
      check(f, child.attrGet('href') || child.attrGet('src'));
    }
}
const allowed = new Set([
  'index.html',
  'guide/index.html',
  'study/index.html',
  'downloads/index.html',
  'downloads/DDL-StudyLeaf.html',
  'downloads/DDL-StudyLeaf-Guide.html',
  ...[
    'reader.js',
    'search.js',
    'style.css',
    'ddl-studyleaf.webp',
    'study.png',
    'dashboard.png',
    'gate.png',
    'lesson.png',
    'cover.png',
    'activation.png',
  ].map((n) => 'assets/' + n),
  ...nav.map((e) => 'guide/' + e.id + '/index.html'),
  ...'study html publish retrospective architecture deployment operations materials testing source public-scope start restore cloud support historical'
    .split(' ')
    .map((n) => 'guide/ref-' + n + '/index.html'),
]);
const publicFiles = list('dist');
assert.deepEqual(new Set(publicFiles.map((f) => f.slice(5))), allowed);
for (const f of publicFiles) {
  if (!/\.(js|html)$/.test(f)) continue;
  const s = read(f);
  const decoded = s.replace(/data:(?:image\/(?:png|webp)|text\/html);base64,([A-Za-z0-9+/]+=*)/g,
    (_, encoded) => Buffer.from(encoded, 'base64').toString('latin1'));
  assert(
    !/AKID[A-Za-z0-9]{32}|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_\w{36}|github_pat_\w{60}/.test(decoded),
    '疑似密钥 ' + f,
  );
  if (f.endsWith('.html')) {
    for (const [, href] of s.matchAll(/<(?:a|link|img|script)\b[^>]*?\s(?:href|src)="([^"]+)"/g))
      check(f, href);
  }
}
for (const f of ['dist/study/index.html', 'dist/downloads/DDL-StudyLeaf.html'])
  assert(fs.readFileSync(f).equals(fs.readFileSync('apps/study/index.html')));
console.log('已核对', count, '处内部引用，公开文件', allowed.size, '个。');
if (process.argv.includes('--external')) {
  (async () => {
    let bad = 0;
    for (const href of external) {
      if (href.startsWith('https://github.com/LuciferBioLab/ddl-studyleaf/blob/main/')) continue;
      try {
        const r = await fetch(href, { signal: AbortSignal.timeout(15000) });
        await r.body?.cancel();
        if (!r.ok) throw Error('HTTP ' + r.status);
      } catch (e) {
        console.error(href.slice(0, 150), e.message);
        bad++;
      }
    }
    if (bad) process.exitCode = 1;
  })();
}

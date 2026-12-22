'use strict';
const fs = require('node:fs');
const path = require('node:path');
const hljs = require('highlight.js');
const MarkdownIt = require('markdown-it');
const escape = new MarkdownIt().utils.escapeHtml;
const read = (name) => fs.readFileSync(name, 'utf8');
const web = (name) => read('apps/website/' + name);
const repo = 'https://github.com/LuciferBioLab/ddl-studyleaf';
const deploy = 'https://vercel.com/new/clone?repository-url=' + encodeURIComponent(repo);
const chapters = JSON.parse(read('docs/navigation.json'));
const manuals = ['start', 'cloud', 'restore', 'support'];
const refs = [
  ...manuals,
  'historical',
  'study',
  'html',
  'publish',
  'retrospective',
  'architecture',
  'deployment',
  'operations',
  'materials',
  'testing',
  'source',
  'public-scope',
];
const pages = [
  ...chapters,
  ...refs.map((id) => ({
    id: 'ref-' + id,
    title: read('docs/' + id + '.md')
      .split('\n')[0]
      .slice(2),
    group: manuals.includes(id) ? '2.1 操作手册' : '参考附录',
    path: 'docs/' + id + '.md',
  })),
];
const groups = [...new Set(pages.map((e) => e.group))];
const num = (e) => String(chapters.indexOf(e) + 1).padStart(2, '0');
const files = new Map();
const css = web('style.css'),
  js = web('reader.js');
const study = fs.readFileSync('apps/study/index.html');
const bookName = 'DDL-StudyLeaf-Guide.html';
const assets = [
  'ddl-studyleaf.webp',
  'study.png',
  'dashboard.png',
  'gate.png',
  'lesson.png',
  'cover.png',
  'activation.png',
];
for (const name of assets) files.set('assets/' + name, fs.readFileSync('docs/assets/' + name));
const asset = (name, offline) => {
  if (!assets.includes(name)) throw Error('未知插图 ' + name);
  if (!offline) return '../../assets/' + name;
  return (
    'data:image/' +
    path.extname(name).slice(1) +
    ';base64,' +
    files.get('assets/' + name).toString('base64')
  );
};
function pageLink(e, base, offline) {
  return offline ? '#' + e.id : base + 'guide/' + e.id + '/';
}
function navigation(base, active, offline) {
  return groups
    .map(
      (group) => `<details ${active?.group === group || (!active && group === groups[0]) ? 'open' : ''}>
  <summary>${group}</summary>${pages
    .filter((e) => e.group === group)
    .map(
      (e) =>
        `<a data-id="${e.id}" ${active === e ? 'aria-current="page"' : ''} href="${pageLink(e, base, offline)}">${chapters.includes(e) ? '<small>' + num(e) + '</small>' : ''}${escape(e.title)}</a>`,
    )
    .join('')}</details>`,
    )
    .join('');
}
function layout(title, base, html, offline = false) {
  const head = offline
    ? `<style>${css}</style>`
    : `<link rel="stylesheet" href="${base}assets/style.css">`;
  const searchIndex = pages.map((e) => [
    pageLink(e, base, offline),
    e.title,
    read(e.path).replace(/\s+/g, ' '),
  ]);
  const index = JSON.stringify(searchIndex).replaceAll('<', '\\u003c');
  const scripts = offline
    ? `<script>const searchIndex=${index};\n${js}</script>`
    : `<script src="${base}assets/search.js"></script><script src="${base}assets/reader.js"></script>`;
  if (!offline)
    files.set(
      'assets/search.js',
      'const searchIndex=' +
        JSON.stringify(searchIndex.map(([, title, txt], i) => [pages[i].id, title, txt])) +
        ';',
    );
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} · DDL StudyLeaf</title>${head}</head>
<body data-base="${base}" id="top">
<header><div class="bar">
<button id="menu" aria-expanded="false" aria-label="章节目录">☰</button>
<a class="brand" href="${offline ? '#top' : base}"><i></i>DDL StudyLeaf</a>
<nav>${offline ? '<a href="#practice">下载自习室</a>' : `<a href="${base}guide/">教程</a><a href="${base}study/">自习室</a><a href="${base}downloads/">下载</a><a href="${deploy}">一键部署 ↗</a>`}
<a href="${repo}">GitHub ↗</a></nav>
<button id="find" aria-label="搜索教程">搜索 <kbd>/</kbd></button><button id="theme" aria-label="切换明暗">◐</button></div></header>
${html}
<dialog id="search"><button class="close">关闭</button><label for="query">搜索章节与正文</label><input id="query" type="search" placeholder="试试 429、换绑、免费额度"><div id="results"></div></dialog>
<dialog id="zoom"><button class="close">关闭</button><img alt="放大预览"></dialog>
<a class="up" href="#top" aria-label="回到顶部">↑</a>
<footer>DDL StudyLeaf　 ·　 <a href="${repo}/blob/main/LICENSE">MIT</a>　 ·　 <a href="${repo}">项目源码 ↗</a></footer>
${scripts}</body></html>`;
}
function render(e, offline) {
  const headings = [];
  const md = new MarkdownIt({
    html: false,
    highlight(code, lang) {
      return hljs.getLanguage(lang)
        ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
        : escape(code);
    },
  });
  md.renderer.rules.heading_open = (tokens, i) => {
    const tag = tokens[i].tag;
    const title = tokens[i + 1].content;
    const id = e.id + '-s' + (headings.length + 1);
    if (tag === 'h1') return '<h1>';
    headings.push({ title, id });
    return `<${tag} id="${id}">`;
  };
  const original = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, i, ...args) => {
    const { info, content } = tokens[i];
    if (info === 'mermaid')
      return `<figure class="flow">${content.includes('sequenceDiagram') ? '访问课程 → 检查会话 → 激活或验证 → 交付文件 → 下次请求复核权限' : '分享入口 → 学习页 → 云函数 → 数据库与私有存储'}<details><summary>查看 Mermaid 源码</summary>${original(tokens, i, ...args)}</details></figure>`;
    const file = e.source && read(e.source).includes(content.trim()) ? ' · ' + e.source : '';
    return `<section class="sample"><div><span>${escape(info + file)}</span><button class="copy">复制</button></div>${original(tokens, i, ...args)}</section>`;
  };
  const body = md
    .render(read(e.path))
    .replace('<p>&lt;!-- calculator --&gt;</p>', () => web('calculator.html'))
    .replace(/src="([^"]+)"/g, (_, src) => 'src="' + asset(path.basename(src), offline) + '"')
    .replace(/href="([^"]+)"/g, (whole, href) => {
      if (/^https?:|^#/.test(href)) return whole;
      const dest = path.posix.join(path.posix.dirname(e.path), decodeURI(href));
      if (!fs.existsSync(dest)) throw Error(e.path + ' → ' + dest);
      const chapter = pages.find((p) => p.path === dest);
      let url = repo + '/blob/main/' + dest;
      if (chapter) url = pageLink(chapter, '../../', offline);
      if (dest === 'README.md') url = offline ? '#top' : '../../';
      if (dest === 'docs/README.md') url = offline ? '#top' : '../';
      if (dest === 'apps/study/index.html' && !chapters.includes(e))
        url = offline ? '#practice' : '../../study/';
      return 'href="' + url + '"';
    });
  const ix = pages.indexOf(e);
  function jump(delta) {
    const next = pages[ix + delta];
    return next
      ? `<a href="${pageLink(next, '../../', offline)}">${delta < 0 ? '← 上一篇' : '下一篇 →'}<br>${escape(next.title)}</a>`
      : '';
  }
  const toc = headings.map((h) => `<a href="#${h.id}">${escape(h.title)}</a>`).join('');
  return {
    toc,
    body: `<article id="${e.id}"><b class="line">${e.group}　${chapters.includes(e) ? num(e) + ' / 24' : ''}</b>${body}<div class="pager">${jump(-1)}${jump(1)}</div></article>`,
  };
}
function reader(body, toc, active, offline = false) {
  return `<div class="reader"><aside>${navigation('../../', active, offline)}</aside><main>${body}</main><div class="toc"><b>本页目录</b><div>${toc}</div></div></div>`;
}
for (const page of pages) {
  const { body, toc } = render(page, false);
  files.set('guide/' + page.id + '/index.html', layout(page.title, '../../', reader(body, toc, page)));
}
const bookIntro = `<section id="practice"><h1>从一张 HTML 到全班的自习室</h1><p>六篇实战 · 24 章 · 离线阅读。外部参考和源码链接需联网。</p><a class="btn" download="DDL-StudyLeaf.html" href="data:text/html;base64,${study.toString('base64')}">下载单页自习室 ↓</a></section>`;
const offline = layout(
  '离线实战手册',
  '',
  reader(bookIntro + pages.map((e) => render(e, true).body).join(''), '', null, true),
  true,
);
files.set('downloads/' + bookName, offline);
if (process.argv.includes('--sync')) fs.writeFileSync('docs/' + bookName, offline);
files.set('study/index.html', study);
files.set('downloads/DDL-StudyLeaf.html', study);
files.set('assets/style.css', css);
files.set('assets/reader.js', js);
function directory(base) {
  return groups
    .map(
      (g, i) =>
        `<section><b class="line">0${i + 1}</b><h2>${g}</h2>${pages
          .filter((e) => e.group === g)
          .map(
            (e) => `<a href="${pageLink(e, base, false)}">${i < 6 ? num(e) + '　' : ''}${e.title}</a>`,
          )
          .join('')}</section>`,
    )
    .join('');
}
files.set(
  'guide/index.html',
  layout(
    '完整教程',
    '../',
    `<main class="wrap"><b class="line">开发实战　 /　 24 章</b><h1>从一张 HTML 到全班的自习室</h1><p>第一次运行 2.1？从 <a href="./ref-start/">Windows 快速上手</a> 开始。已有环境先读 <a href="./ref-restore/">换机与恢复</a>。</p><div class="grid">${directory('../')}</div></main>`,
  ),
);
files.set(
  'downloads/index.html',
  layout(
    '离线下载',
    '../',
    `<main class="wrap"><h1>把复习页带走</h1><p>下载后用浏览器打开，无需联网。手机若只显示源码，请保存到文件后换浏览器打开。</p><div class="grid"><section><h2>单页自习室</h2><p>六道统计练习，进度保存在当前浏览器。</p><a download href="./DDL-StudyLeaf.html">下载 HTML ↓</a></section><section><h2>完整图文手册</h2><p>24 章实战、搜索、计算器和源码解读。</p><a download href="./${bookName}">下载离线手册 ↓</a></section><section><h2>项目源码</h2><p>包括授权演示、部署脚本和自动测试。</p><a href="${repo}/archive/refs/heads/main.zip">下载主分支 ZIP ↗</a></section></div></main>`,
  ),
);
files.set(
  'index.html',
  layout('从一张 HTML 到全班的自习室', './', web('home.html').replaceAll('VERCEL_URL', deploy)),
);
if (fs.existsSync('dist') && fs.lstatSync('dist').isSymbolicLink())
  throw Error('输出目录不得为符号链接');
fs.rmSync('dist', { recursive: true, force: true });
for (const [file, data] of files) {
  fs.mkdirSync(path.dirname('dist/' + file), { recursive: true });
  fs.writeFileSync('dist/' + file, data);
}
console.log('已构建', chapters.length, '章，', refs.length, '份附录，', files.size, '个公开文件。');

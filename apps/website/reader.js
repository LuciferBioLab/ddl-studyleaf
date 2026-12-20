'use strict';
const $ = (selector) => document.querySelector(selector);
const base = document.body.dataset.base;
const search = $('#search');
const query = $('#query');
const menu = $('#menu');
const side = $('aside');
if (!side) menu.hidden = true;
function drawer(open) {
  document.body.classList.toggle('drawer', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => drawer(!document.body.classList.contains('drawer'));
document.addEventListener('click', (event) => {
  if (!event.target.closest('#menu,aside') || event.target.closest('aside a')) drawer(false);
});
try {
  document.body.classList.toggle('dark', localStorage.getItem('leaf-theme') === 'dark');
} catch {}
$('#theme').onclick = () => {
  const dark = document.body.classList.toggle('dark');
  try {
    localStorage.setItem('leaf-theme', dark ? 'dark' : 'light');
  } catch {}
};
query.oninput = () => {
  const value = query.value.trim().toLowerCase();
  const results = $('#results');
  results.replaceChildren();
  for (const [url, title, body] of searchIndex) {
    const i = body.toLowerCase().indexOf(value);
    if (i === -1) continue;
    const a = document.createElement('a');
    a.href = base ? base + 'guide/' + url + '/' : url;
    a.textContent = title;
    const snippet = document.createElement('small');
    if (value) snippet.textContent = body.slice(Math.max(0, i - 20), i + 35);
    a.append(snippet);
    a.onclick = () => search.close();
    results.append(a);
  }
  if (!results.children.length) results.textContent = '没有找到，试试更短的关键词。';
};
$('#find').onclick = () => {
  search.showModal();
  query.oninput();
  query.focus();
  query.select();
};
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') drawer(false);
  if (event.key === '/' && !$('dialog[open]') && !event.target.matches('input,textarea')) {
    event.preventDefault();
    $('#find').click();
  }
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
}
for (const img of document.querySelectorAll('article img,.feature img')) {
  img.tabIndex = 0;
  img.onclick = () => {
    $('#zoom img').src = img.src;
    $('#zoom').showModal();
  };
  img.onkeydown = (e) => {
    if (e.key === 'Enter') img.click();
  };
}
for (const btn of document.querySelectorAll('.copy')) {
  btn.onclick = async () => {
    const code = btn.closest('.sample').querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      btn.textContent = '已复制';
    } catch {
      const r = document.createRange();
      r.selectNodeContents(code);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      btn.textContent = document.execCommand('copy') ? '已复制' : '请手动复制';
    }
    setTimeout(() => (btn.textContent = '复制'), 1800);
  };
}
if (side) {
  const articles = [...document.querySelectorAll('article')];
  let current;
  function update() {
    const active = articles.findLast((a) => a.getBoundingClientRect().top < 150) || articles[0];
    if (current !== active) {
      current = active;
      const link = side.querySelector('[data-id="' + current.id + '"]');
      side.querySelector('[aria-current]')?.removeAttribute('aria-current');
      link.setAttribute('aria-current', 'page');
      link.parentElement.open = true;
      if (!base) {
        const toc = $('.toc div');
        toc.replaceChildren();
        for (const h of active.querySelectorAll('h2,h3')) {
          const a = document.createElement('a');
          a.href = '#' + h.id;
          a.textContent = h.textContent;
          toc.append(a);
        }
      }
    }
    const h = [...active.querySelectorAll('h2,h3')].findLast((n) => n.getBoundingClientRect().top < 150);
    for (const a of document.querySelectorAll('.toc a'))
      a.classList.toggle('current', a.hash === '#' + h?.id);
  }
  addEventListener('scroll', update, { passive: true });
  update();
}
const calc = $('#calc');
if (calc) {
  for (const input of calc.querySelectorAll('input')) {
    input.type = 'number';
    const count = ['people', 'subjects', 'visits', 'days'].includes(input.name);
    input.min = count ? 1 : 0;
    input.step = count ? '1' : 'any';
    input.required = input.name !== 'price';
  }
  calc.onsubmit = (e) => e.preventDefault();
  calc.oninput = () => {
    const out = calc.querySelector('output');
    if (!calc.checkValidity()) {
      out.value = '请核对人数、天数、比例与单价。';
      return;
    }
    const raw = Object.fromEntries(new FormData(calc));
    const { people, subjects, size, visits, days, cache, hit, calls, free, price } = Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [k, Number(v)]),
    );
    const first = (people * subjects * size) / 1000;
    const total = first * (1 + (visits * days - 1) * (1 - (cache * hit) / 10000));
    const cost = Math.max(0, total - free) * price;
    const requests = people * subjects * visits * days * calls;
    out.value =
      `首轮 ${first.toFixed(2)} GB · 总计 ${total.toFixed(2)} GB · 约 ${Math.ceil(requests)} 次请求` +
      (raw.price === '' ? '' : ' · 超额出网约 ¥' + cost.toFixed(2));
  };
  calc.oninput();
}

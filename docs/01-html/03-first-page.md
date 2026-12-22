# 手写第一张会判分的复习卡

新建一个空目录，把下面整段保存为 UTF-8 的 `index.html`，用浏览器打开。两项都点一遍，再刷新，观察计数。这个小实验和完整自习室使用不同的进度键。

```html
<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>第一张复习卡</title>
<style>
  body { max-width: 36rem; margin: 10vh auto; padding: 1rem; font: 18px/1.7 system-ui; }
  button { padding: .7rem 1rem; margin: .25rem; font: inherit; }
  output { display: block; margin-top: 1rem; color: #16584a; }
</style>
<h1>描述统计</h1>
<p>把 2、3、3、4、28 中的 28 改为 280，哪个统计量保持不变？</p>
<button type="button" data-id="mean">平均数</button>
<button type="button" data-id="median">中位数</button>
<output aria-live="polite"></output>
<script>
  const key = 'my-notes-S01';
  const output = document.querySelector('output');
  let count = 0;
  try { count = Number(localStorage.getItem(key)) || 0; } catch {}
  output.textContent = '已练习 ' + count + ' 次';
  for (const b of document.querySelectorAll('button')) {
    b.onclick = () => {
      const right = b.dataset.id === 'median';
      count++;
      output.textContent = (right ? '答对了。' : '再想想。') +
        '中间的数始终是 3。已练习 ' + count + ' 次。';
      try { localStorage.setItem(key, String(count)); }
      catch { output.textContent += ' 浏览器未允许保存。'; }
    };
  }
</script>
</html>
```

HTML 把问题、按钮和反馈放在一起。CSS 负责行宽、字号和触控区域。JavaScript 在点击时比对选项并写入本地记录。拿掉网络也能运行，因为题目和程序都在文件里。这也意味着任何得到文件的人都能查看答案。

## 从点击读到反馈

按钮的 `data-id` 存选项名，点击时和 `median` 比较。打开开发者工具，把按钮顺序换一下再做，正确答案仍跟着标识走。若把标识拼错，显示文字正确也会判错。`aria-live` 让读屏软件获知结果变化。

[查看实现 · examples/basic/index.html](../../examples/basic/index.html) · [全部章节](../README.md)

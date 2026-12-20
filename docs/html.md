# 把一段笔记做成可交互的 HTML 复习页

[首页](../README.md) · [学习方法](study.md) · [完整单文件](../apps/study/index.html) · [发布与部署](publish.md)

笔记里写着「极端值对平均数影响较大」。如果页面一打开就显示这句话，你无法判断自己是否能独立选对。把结论换成一道选择题，先让读者提交判断，再解释原因。下一次打开时，网页还可以用上一次的选择来安排重练。

## 一、先写一个能跑的最小页面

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

## 二、把自己的第一题加到完整页面

复制 [apps/study/index.html](../apps/study/index.html) 到私人目录，先原样打开一次。用文本编辑器搜索 `const cards = [`，在数组结尾的 `];` 之前插入下面的对象。记得先在上一题的 `}` 后加英文逗号。

```js
{
  id: 'S04',
  topic: '描述统计',
  stem: '把 2、3、3、4、28 中的 28 改为 280，平均数增加多少？',
  options: ['50.4', '252', '0'],
  answer: 0,
  why: '总和多了 252，样本量还是 5。平均数增加 252 ÷ 5 = 50.4。'
}
```

- `answer` 按 0 起算。上例的 0 表示第一项。示例页面建议保持三个选项。
- `id` 是进度索引。将题目挪到下一章时沿用原编号。更换考点或调整选项顺序时分配新编号，避免旧选项被误读。
- 换课程时，把 `const key = 'ddl-studyleaf-stats-v1'` 改成该课程独有的值。导入会检查课程、题号和选项范围。删题前先备份旧网页和记录，旧记录包含已删除题号时会被拒绝。
- 题干和解析以文本显示。仅使用自己审阅过的数据，不直接粘贴陌生脚本或含结束脚本标签的片段。单引号要转义，也可用 JSON 字符串表示。

保存后刷新，确认总数从 6 变成 7。选择「全部」，第七题先故意答错，再从「待复习」答对，核对首次答对数没有因此增加。原示例的自动测试按六题编写，改自己的课程时同步调整测试数据。

## 三、从答题记录计算复习量

[源码](../apps/study/index.html) 中的 `choose` 固定首次选择、更新最近一次选项，`stats` 在每次保存后重算计划。以 S01 第一次选错、第二次选对但仍想再练为例，导出的文件可以这样读。

```json
{
  "course": "ddl-studyleaf-stats-v1",
  "exam": "2026-05-23",
  "records": {
    "S01": { "first": 0, "last": 1, "tries": 2, "flag": true }
  }
}
```

一道题只有在「没做过」和「做过但要重练」中的一种状态下才计入剩余任务。错题再加标记也只计一次。下面的逻辑可以在页面脚本内复用。

```js
const pending = cards.filter(c => {
  const r = data.records[c.id];
  return !r || r.flag || r.last !== c.answer;
}).length;
const perDay = days > 0 ? Math.ceil(pending / days) : pending;
```

`days` 来自考试日期与本地今天的日历差。先取本地年月日，再将两个日期都按零点换算，避免晚上把明天误算成零天。当天或已过期分别显示提示。建议量是实时均摊值，之前完成了多少题不会被重复扣除。

## 四、验证页面是否真的可用

| 操作 | 应该看到 |
|---|---|
| 未来三天，六题全新 | 建议每天两题 |
| S01 选第一项 | 显示解释，未做五题，待复习一题 |
| S02 选第一项并手动标记 | 待复习两题，首次答对一题 |
| 重练 S01 选第二项 | 待复习减少，首次成绩不变 |
| 重新打开并导入之前的记录 | 确认覆盖后还原日期和题目状态 |
| 尝试导入空对象 | 提示文件不匹配，保留原进度 |

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx playwright install chromium webkit
npm run test:study
```

[浏览器测试](../tests/browser/study.cjs) 以本机拦截方式提供 HTML，固定日期，用桌面宽度和手机宽度验证。外部请求或脚本异常都会让测试失败。它没有覆盖每种浏览器对本地文件存储的处理。

## 五、什么时候需要后端

自编公开题适合单文件。多科大题库可以把首页、题目分片和插图分开，按需加载。若课程只给已授权的人看，服务器必须在文件发送前检查权限。

| 层次 | 从哪里开始 | 保存什么 |
|---|---|---|
| 独立自习室 | [单文件源码](../apps/study/index.html) | 本机日期、首次与最近答案、标记、练习次数 |
| 最小授权演示 | [内科页面](../examples/fixtures/im/index.html) 与[作答脚本](../examples/fixtures/im/text/1.js) | 本机的一次选择，授权由临时数据库管理 |
| 分章课程 | [示例首页](../examples/courses/im/index.html) 与[章节分片](../examples/courses/im/text/1.js) | 原课程自己的导入、导出格式和永久题号 |
| 服务端 | [请求处理](../backend/functions/review-lab/index.js) 与[数据库函数](../backend/database/02-api.sql) | 授权、绑定、使用状态和版本信息 |

这些示例各自独立。不要把单文件直接塞进原课程导入器。要把新课接入授权服务，先确定题号、分片和导出格式，再按[课程适配指南](materials.md)建立映射、检查关系、演练迁移。

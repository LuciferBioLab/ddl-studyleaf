# 手机上能单手完成一次练习吗？

电脑上能点到的选项，在窄屏上可能挤成一行。把第三章的小例子另存一份，保留 viewport，在样式末尾加入下面的规则。

```css
@media (max-width: 480px) {
  body { margin: 1rem auto; overflow-wrap: anywhere; }
  button { width: 100%; min-height: 48px; margin: 6px 0; }
  output { padding-bottom: env(safe-area-inset-bottom); }
}
```

## 倒计时别多算一天

三天后考试，按考前的三个学习日分配六道新题，每天两题。考试当天不能除以零。下例在控制台里试算，把 3 改成 0 再试。

```js
const remaining = 6, days = 3
console.log(Math.ceil(remaining / Math.max(1, days)))
```

## 重跑完整页面的浏览器测试

```sh
npm ci --ignore-scripts
npx playwright install chromium webkit
npm run test:study
```

测试固定日期，检查倒计时、重练、导入导出和页面溢出。手机再把系统字号放大一档，检查长选项、解析和下一题能否完整读到。若只在真机出错，记录设备、系统和打开方式。

[查看实现 · tests/browser/study.cjs](../../tests/browser/study.cjs) · [全部章节](../README.md)

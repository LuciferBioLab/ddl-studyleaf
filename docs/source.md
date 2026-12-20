# 项目来源、版本与复现边界

[首页](../README.md) · [开发复盘](retrospective.md) · [公开范围](public-scope.md) · [验证手册](testing.md)

## 从哪里开始

DDL StudyLeaf 在 `review-gate-v0.1.0.zip` 公开教学快照的基础上整理。原包附有 [MIT 许可](../LICENSE)、[第三方说明](../THIRD_PARTY.md) 和 115 项文件校验清单，整理前逐项核验通过。原包的 SHA-256 如下，便于持有原文件的人比对。

```text
ec38d00739153eb979d894ce7210b68e208e964d1bae988cd67e8c4da6a2d0c0
```

原始压缩包没有 Git 历史。新仓库的第一次提交记录该公开快照，之后的提交记录教学扩展。`v0.1.0` 标记对应原版，包内的 `review-gate`、`review-lab` 和 `REVIEW_GATE_*` 沿用原工具的标识，便于复现。没有假设原作者的开发顺序、逐字对话或学习成绩。

| 来历 | 内容 | 可以怎样查证 |
|---|---|---|
| 原项目的历史记录 | 两科合计 1,979 道题、764 个受保护文件，链接切换与延迟观察 | [开发复盘](retrospective.md)、[计时数据](evidence/timings.json)、[抽验摘要](evidence/cutover.json) |
| 原版可以运行的代码 | Node 服务、管理界面、SQL、两科合成示例、发布与回滚工具 | [架构](architecture.md)、[验证命令](testing.md)、[资料约定](materials.md) |
| 本次新增 | DDL 倒计时、六道原创练习、错题队列、导入导出、自习室截图、学习和开发教程 | [自习室](../apps/study/index.html)、[网页测试](../tests/browser/study.cjs)、[七天计划](study.md) |
| 本次新增的部署支持 | 仅手动触发的公开单页工作流 | [工作流文件](../.github/workflows/pages.yml)、[部署说明](publish.md) |

原课程的医学题目、教材插图和工作日志未随包提供。统计练习和七天安排为本次教学示例，未用真实学生记录做效果评估。没有在新账号上重建原云服务，也没有可供访问的原站或管理凭据。

## 在本地复核

先解压下载的项目，用 UTF-8 终端进入根目录。第一条按本次快照清单比对文件。其余命令复算原始计时并检查示例。浏览器和资料工具依赖见[验证手册](testing.md)。

```sh
python -B -m tools.verify.verify_package
python -B -m tools.verify.compare
npm ci --ignore-scripts --no-fund --no-audit
npm test
npm run test:study
npm run test:ui
npm run test:campus
python -B -m unittest discover -s tests -p "test_*.py"
python -B -m tests.browser.entry_progress
```

如果拿到的是完整 Git 仓库，还可以查看两版之间的差异。

```sh
git log --oneline --reverse
git diff --stat v0.1.0 HEAD
git show v0.1.0:README.md
```

本次在 Linux、Node.js 24 与 Python 3.12 环境复核。校园网实验每组按顺序完成 600 次激活与 600 次复访，无法据此推算峰值并发。桌面和手机宽度在 Chromium 与 WebKit 中模拟。上线前仍需在实际设备、网络和域名上检查。

## 怎样生成离线图文手册

在项目根目录安装好 Python 3.12 以上版本和 Pandoc 3 后运行下方命令。只阅读手册时，直接用浏览器打开源码包里的 `docs/DDL-StudyLeaf-Guide.html` 即可。

```sh
python -B tools/build_guide.py
```

[生成脚本](../tools/build_guide.py)按目录顺序读取 16 份中文文档，转换标题、表格和代码块，再把封面、截图和自习室文件嵌进同一份 HTML。离线版把流程图改为文字说明，保留仓库版中的源码路径。重新生成会覆盖手册，修改内容请从对应的 Markdown 文件入手。

## 外部资料

- [网页本地存储的行为与限制](https://developer.mozilla.org/zh-CN/docs/Web/API/Window/localStorage)，尤其是本地文件地址的差异。
- [GitHub Pages 发布来源](https://docs.github.com/zh/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) 与 [自定义发布工作流](https://docs.github.com/zh/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)，用于设置公开的单页演示。
- [云开发默认域名限制](https://docs.cloudbase.net/service/alias) 和 [原托管平台参考](https://service.oray.com/question/57314.html)，对应原版[部署记录](deployment.md)。实际政策以平台当时的说明为准。

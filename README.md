![DDL StudyLeaf，把期末复习做成一张 HTML 网页](docs/assets/ddl-studyleaf.webp)

# DDL StudyLeaf · 从一张 HTML 到全班的自习室

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLuciferBioLab%2Fddl-studyleaf)
[**下载单页自习室**](https://github.com/LuciferBioLab/ddl-studyleaf/raw/4276077e92c19174d8dd9b541ae23207ff31f7ec/apps/study/index.html)　·　[**下载离线手册**](https://github.com/LuciferBioLab/ddl-studyleaf/raw/4276077e92c19174d8dd9b541ae23207ff31f7ec/docs/DDL-StudyLeaf-Guide.html)　·　[**2.0 项目 ZIP**](https://github.com/LuciferBioLab/ddl-studyleaf/archive/4276077e92c19174d8dd9b541ae23207ff31f7ec.zip)

**[完整教程 · 六篇 24 章](docs/README.md)　 /　 [校园网 429 实验](docs/04-optimization/16-campus-network.md)　 /　 [免费额度怎么算](docs/05-maintenance/20-budget.md)　 /　 [原工程复盘](docs/retrospective.md)**

最开始，我只想把课件里的考点变成几道能点、能判分、能记住错题的题。把网页发进班群之后，问题变了。改了一道答案，怎么让同学收藏的链接继续有效？资料放在公开网页里，加个密码框够不够？同一个校园网，为什么前 36 个人能进，第 37 个人却被拦？

这个仓库有一张能直接练习的 HTML、一套可在本机跑通的分科授权系统，以及把它们做出来的过程。公开练习是六道自编统计题，授权演示用两份合成课程。

## 现在就试一题

**直接用**　下载上方单页 HTML，用浏览器打开。第一题选「平均数」，读完解析，再到「待复习」改选中位数。重练通过后，第一次答错的成绩还在。

**自己上线**　按钮导入仓库默认分支。若主分支尚未包含 2.0，请先下载上方 ZIP，把解压后的文件放进自己的 Git 仓库，再从 Vercel 导入该仓库。主分支已有 2.0 时，点 Deploy，登录 Vercel 并创建自己的 Git 副本。根目录保持默认，部署后从首页进入自习室或教程。公开站不需要云密钥。[部署步骤与失败排查](docs/02-deployment/07-vercel.md) · [GitHub Pages 自动发布](docs/02-deployment/08-pages.md)

![自习室答题、错题记录与解析](docs/assets/study.png)

<details>
<summary>看看手机激活页、课程页面和管理后台</summary>
<p>
  <img src="docs/assets/gate.png" width="32%" alt="手机激活页面">
  <img src="docs/assets/lesson.png" width="32%" alt="手机练习页">
</p>
<img src="docs/assets/dashboard.png" alt="两科授权管理演示">
</details>

## 本机三分钟跑通

安装 Node.js 24.11 或更新的 24.x 版本。下载 ZIP 并解压后从第三行开始，或者直接克隆仓库。

```bash
git clone https://github.com/LuciferBioLab/ddl-studyleaf.git
cd ddl-studyleaf
npm ci --ignore-scripts
npm run dev
```

打开终端显示的 `http://127.0.0.1:5173/`。网址只在启动服务的电脑上有效。按 Ctrl+C 退出。

想试激活码、撤销和管理台，运行另一套本机演示。

```bash
npm start
```

Windows 也可以双击 `deploy/windows/启动本地演示.cmd`。终端会显示两科地址、临时激活码和管理口令。先用内科码打开妇产科，确认跨科会被拒绝。再用对应的码激活。演示退出后临时数据库清空。[完整操作](docs/06-reproduction/23-local.md)

## 从一道题到两套课程

最小的题目只需要一段数据。在 [自习室源码](apps/study/index.html) 搜索 `const cards` 并在数组末尾追加新对象，注意前一个对象后的逗号。

```js
{
  id: 'S07', topic: '描述统计',
  stem: '把 2、3、3、4、28 中的 28 改为 280，平均数增加多少？',
  options: ['50.4', '252', '0'],
  answer: 0,
  why: '总和增加 252，样本数仍为 5。'
}
```

原项目的两科合计 1,979 题、764 个需要授权的文件。旧站一次匿名请求就能下载 1,674 个答案字段。后来我把花生壳 Drop 留作分享入口，腾讯云 CloudBase 负责授权和交付资料。旧浏览器先导出记录，再点链接进入新站。

```mermaid
flowchart LR
    A[同学] --> B[公开自习室]
    B --> C[浏览器进度]
    A --> D[花生壳 Drop 旧链接]
    D -->|主动点击| E[腾讯云 CloudBase 云函数]
    E -->|核对科目和绑定| F[(PostgreSQL)]
    E -->|授权后读文件| G[私有存储]
    H[管理后台] --> E
    I[资料工具] -->|增量更新| G
    I -->|切换版本| F
```

## 白嫖、校园网与踩坑

**省掉反复传输。** 答题、判分和错题记录放在浏览器。授权版复访先查权限，脚本和图片没变才返回 304。以 300 人、两科、每科 2 MB 为例，第一次传输就有约 1.2 GB。离线手册第 20 章可以自己调人数和命中率。原项目用量门槛不代表今天可用的免费套餐。

**同一个出口不等于同一台设备。** 旧规则在五分钟内把全班的第 37 次激活挡住了。数据库改按出口和已签发码计数，应用层把激活与其他操作的预算分开。

```js
if(!admin&&op==='activate')limited('activate:'+lim,720);
else limited(lim,250);
```

这是[服务端节选](backend/functions/review-lab/index.js)，数字是当时单实例每分钟的实验配置。重跑以下两条命令观察修复结果和历史延迟。

```bash
npm run test:campus
python -B -m tools.verify.compare
```

| 证据 | 读数与边界 |
|---|---|
| [同一出口的顺序实验](docs/evidence/campus-local.json) | 300 个模拟学习者，600 次激活和 600 次复访。第 37 次未知码被拒后，有效码仍能用。未测 300 人同时打开 |
| [历史浏览器采样](docs/testing.md) | iPad WebKit 模拟从原站 40 ms 到旧分享入口 532 ms，增加 492 ms，超过预定目标 |
| [微信、分享资源不可用](docs/04-optimization/18-connection.md) | 区分网络故障、平台提示、授权和进度迁移，保留真机验证的限制 |

## 选一条学习路线

| 想完成的事情 | 从这里开始 |
|---|---|
| 01–05　把笔记变成能练的题 | [第一张卡片](docs/01-html/03-first-page.md) · [错题记录](docs/01-html/04-records.md) · [考前七天](docs/study.md) |
| 06–10　把网页发进班群 | [Vercel](docs/02-deployment/07-vercel.md) · [Pages](docs/02-deployment/08-pages.md) · [花生壳 Drop](docs/02-deployment/09-drop.md) |
| 11–15　让受限资料按科目开放 | [腾讯云](docs/03-cloudbase/12-cloudbase.md) · [数据库](docs/03-cloudbase/13-database.md) · [管理台](docs/03-cloudbase/15-admin.md) |
| 16–19　定位校园网与性能问题 | [两层限流的代码](docs/04-optimization/17-rate-limit.md) · [缓存与性能复算](docs/04-optimization/19-performance.md) |
| 20–22　控制成本、维护题库 | [免费额度](docs/05-maintenance/20-budget.md) · [增量更新](docs/05-maintenance/21-update.md) · [回滚](docs/05-maintenance/22-rollback.md) |
| 23–24　独立复现 | [本机闭环](docs/06-reproduction/23-local.md) · [上线验收](docs/06-reproduction/24-launch.md) |

## 仓库地图

```text
apps/        自习室、教程界面和本机演示
backend/     云函数与 PostgreSQL 迁移
deploy/      腾讯云、Drop 和 Windows 操作入口
docs/        24 章教程、参考文档、截图与脱敏证据
examples/    可复制的第一张卡、课程与最小测试资料
tools/       构建、管理、资料处理和核验
tests/       单元、浏览器、集成与部署测试
```

公开站只上传 `dist/`。受限课程、真实学生记录、账户密钥请保留在仓库之外。原站地址和真实题库未公开。[项目来源](docs/source.md) · [安全说明](SECURITY.md) · [贡献指南](CONTRIBUTING.md) · [版本记录](CHANGELOG.md) · [MIT](LICENSE) · [第三方说明](THIRD_PARTY.md)

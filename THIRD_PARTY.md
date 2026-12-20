# 第三方组件和内容归属

此源码包不捆绑已安装的 npm 模块、浏览器、字体文件、数据库二进制或云端 CLI。开源许可只涉及有权发布的仓库内容。自行安装或再分发依赖时，请分别检查相应版本的许可证和通知文件。

| 依赖或工具 | 作用 | 版本依据 |
|---|---|---|
| Node.js、npm | HTTP 服务和测试 | [根项目配置](package.json) |
| `@electric-sql/pglite` | 本机临时 PostgreSQL | [根锁文件](package-lock.json) |
| Markdown-it、Highlight.js | 教程渲染与代码高亮 | [根锁文件](package-lock.json) |
| Playwright、Chromium / WebKit | 自动化本机浏览器演练 | [根锁文件](package-lock.json)，浏览器另装 |
| `@cloudbase/node-sdk` | 可选的真实云函数适配器 | [云函数依赖锁](backend/functions/review-lab/package-lock.json) |
| Python、Pillow、httpx | 资料校验、图片检查与云环境工具 | [Python 依赖](requirements.txt) |
| Windows DPAPI、Tk、官方云服务和托管 CLI | 仅特定平台的本机工具或外部服务 | 不随包分发；各服务名称仅用于描述接入过程 |

示例练习、配图和演示截图专为公开复现制作，不包含教材原图、真实题目、私人联系方式或登录信息。实际课程的文字、版式、商标及第三方平台内容不随本项目获得许可。本项目不代表上述平台，也不表示获得其背书。

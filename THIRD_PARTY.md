# 第三方组件和内容归属

> 初版教程（v0.1）。新版操作和命令以仓库首页及新版运维手册为准。

此源码包不捆绑已安装的 npm 模块、浏览器、字体文件、数据库二进制或云端 CLI。开源许可只涉及有权发布的仓库内容。自行安装或再分发依赖时，请分别检查相应版本的许可证和通知文件。

| 依赖或工具 | 作用 | 版本依据 |
|---|---|---|
| Node.js、npm | HTTP 服务和测试 | [根项目配置](package.json) |
| `@electric-sql/pglite` | 本机临时 PostgreSQL | [根锁文件](package-lock.json) |
| Markdown-it、Highlight.js | 教程渲染与代码高亮 | [根锁文件](package-lock.json) |
| Playwright、Chromium / WebKit | 自动化本机浏览器演练 | [根锁文件](package-lock.json)，浏览器另装 |
| `@cloudbase/node-sdk` | 可选的真实云函数适配器 | [云函数依赖锁](functions/review-lab/package-lock.json) |
| Python、Pillow、httpx | 资料校验、图片检查与云环境工具 | [Python 依赖](requirements.txt) |
| Windows DPAPI、Tk、官方云服务和托管 CLI | 仅特定平台的本机工具或外部服务 | 不随包分发；各服务名称仅用于描述接入过程 |

示例练习、配图和演示截图专为公开复现制作，不包含教材原图、真实题目、私人联系方式或登录信息。实际课程的文字、版式、商标及第三方平台内容不随本项目获得许可。本项目不代表上述平台，也不表示获得其背书。


## 锁文件抽查与清单

下表来自三份 npm 锁文件的 license 字段，按安装位置计，不含已安装模块。不是法律意见。Python 见 requirements.lock：Pillow (MIT-CMU)、httpx/httpcore (BSD)、anyio / idna (MIT / BSD)、certifi (MPL-2.0)、h11 (MIT)、typing_extensions (PSF)。重新分发依赖或二进制前请检查安装包中的版权与通知。

### package-lock.json

| 包路径 | 版本 | 许可 |
|---|---|---|
| node_modules/@electric-sql/pglite | 0.6.3 | Apache-2.0 |
| node_modules/argparse | 3.0.5 | PSF-2.0 |
| node_modules/entities | 8.1.0 | BSD-2-Clause |
| node_modules/fsevents | 2.3.2 | MIT |
| node_modules/highlight.js | 11.13.0 | BSD-3-Clause |
| node_modules/linkify-it | 6.1.2 | MIT |
| node_modules/markdown-it | 15.1.1 | MIT |
| node_modules/mdurl | 2.1.0 | MIT |
| node_modules/playwright | 1.62.1 | Apache-2.0 |
| node_modules/playwright-core | 1.62.1 | Apache-2.0 |
| node_modules/punycode.js | 2.3.1 | MIT |
| node_modules/uc.micro | 3.0.0 | MIT |

### functions/review-lab/package-lock.json

| 包路径 | 版本 | 许可 |
|---|---|---|
| node_modules/@cloudbase/adapter-interface | 0.8.0 | MIT |
| node_modules/@cloudbase/adapter-wx_mp | 1.5.1 | MIT |
| node_modules/@cloudbase/js-sdk | 3.11.4 | Apache-2.0 |
| node_modules/@cloudbase/js-sdk/node_modules/bson | 6.10.4 | Apache-2.0 |
| node_modules/@cloudbase/node-sdk | 4.2.3 | MIT |
| node_modules/@cloudbase/signature-nodejs | 2.2.2 | Apache-2.0 |
| node_modules/@cloudbase/wx-cloud-client-sdk | 1.8.11 | MIT |
| node_modules/@mattiasbuelens/web-streams-adapter | 0.1.0 | MIT |
| node_modules/@tootallnate/once | 2.0.1 | MIT |
| node_modules/@types/clone | 2.1.4 | MIT |
| node_modules/agent-base | 6.0.2 | MIT |
| node_modules/agentkeepalive | 4.6.0 | MIT |
| node_modules/asynckit | 0.4.0 | MIT |
| node_modules/axios | 0.27.2 | MIT |
| node_modules/bson | 7.4.0 | Apache-2.0 |
| node_modules/buffer-equal-constant-time | 1.0.1 | BSD-3-Clause |
| node_modules/call-bind-apply-helpers | 1.0.2 | MIT |
| node_modules/call-bound | 1.0.4 | MIT |
| node_modules/clone | 2.1.2 | MIT |
| node_modules/combined-stream | 1.0.8 | MIT |
| node_modules/core-js-pure | 3.51.0 | MIT |
| node_modules/debug | 4.4.3 | MIT |
| node_modules/delayed-stream | 1.0.0 | MIT |
| node_modules/dunder-proto | 1.0.1 | MIT |
| node_modules/ecdsa-sig-formatter | 1.0.11 | Apache-2.0 |
| node_modules/es-define-property | 1.0.1 | MIT |
| node_modules/es-errors | 1.3.0 | MIT |
| node_modules/es-object-atoms | 1.1.2 | MIT |
| node_modules/es-set-tostringtag | 2.1.0 | MIT |
| node_modules/follow-redirects | 1.16.3 | MIT |
| node_modules/form-data | 4.0.7 | MIT |
| node_modules/function-bind | 1.1.2 | MIT |
| node_modules/get-intrinsic | 1.3.0 | MIT |
| node_modules/get-proto | 1.0.1 | MIT |
| node_modules/gopd | 1.2.0 | MIT |
| node_modules/has-symbols | 1.1.0 | MIT |
| node_modules/has-tostringtag | 1.0.2 | MIT |
| node_modules/hasown | 2.0.4 | MIT |
| node_modules/http-proxy-agent | 5.0.0 | MIT |
| node_modules/https-proxy-agent | 5.0.1 | MIT |
| node_modules/humanize-ms | 1.2.1 | MIT |
| node_modules/is-stream | 2.0.1 | MIT |
| node_modules/jsonwebtoken | 9.0.3 | MIT |
| node_modules/jwa | 2.0.1 | MIT |
| node_modules/jws | 4.0.1 | MIT |
| node_modules/jwt-decode | 3.1.2 | MIT |
| node_modules/lodash | 4.18.1 | MIT |
| node_modules/lodash.includes | 4.3.0 | MIT |
| node_modules/lodash.isboolean | 3.0.3 | MIT |
| node_modules/lodash.isinteger | 4.0.4 | MIT |
| node_modules/lodash.isnumber | 3.0.3 | MIT |
| node_modules/lodash.isplainobject | 4.0.6 | MIT |
| node_modules/lodash.isstring | 4.0.1 | MIT |
| node_modules/lodash.once | 4.1.1 | MIT |
| node_modules/math-intrinsics | 1.1.0 | MIT |
| node_modules/mime-db | 1.52.0 | MIT |
| node_modules/mime-types | 2.1.35 | MIT |
| node_modules/ms | 2.1.3 | MIT |
| node_modules/node-fetch | 2.7.0 | MIT |
| node_modules/object-inspect | 1.14.0 | MIT |
| node_modules/punycode | 1.4.1 | MIT |
| node_modules/qs | 6.17.2 | BSD-3-Clause |
| node_modules/regenerator-runtime | 0.14.1 | MIT |
| node_modules/retry | 0.13.1 | MIT |
| node_modules/safe-buffer | 5.2.1 | MIT |
| node_modules/semver | 7.8.6 | ISC |
| node_modules/side-channel | 1.1.1 | MIT |
| node_modules/side-channel-list | 1.0.1 | MIT |
| node_modules/side-channel-map | 1.0.1 | MIT |
| node_modules/side-channel-weakmap | 1.0.2 | MIT |
| node_modules/tr46 | 0.0.3 | MIT |
| node_modules/url | 0.11.4 | MIT |
| node_modules/web-streams-polyfill | 4.5.1 | MIT |
| node_modules/webidl-conversions | 3.0.1 | BSD-2-Clause |
| node_modules/whatwg-url | 5.0.0 | MIT |
| node_modules/ws | 8.23.3 | MIT |

### operators/package-lock.json

| 包路径 | 版本 | 许可 |
|---|---|---|
| node_modules/@aweray/hsk-cli | 0.11.25 | MIT |
| node_modules/@cloudbase/cli | 3.10.1 | ISC |
| node_modules/ansi-styles | 4.3.0 | MIT |
| node_modules/chalk | 4.1.2 | MIT |
| node_modules/color-convert | 2.0.1 | MIT |
| node_modules/color-name | 1.1.4 | MIT |
| node_modules/commander | 11.1.0 | MIT |
| node_modules/has-flag | 4.0.0 | MIT |
| node_modules/node-fetch | 2.7.0 | MIT |
| node_modules/supports-color | 7.2.0 | MIT |
| node_modules/tr46 | 0.0.3 | MIT |
| node_modules/webidl-conversions | 3.0.1 | BSD-2-Clause |
| node_modules/whatwg-url | 5.0.0 | MIT |

![DDL StudyLeaf](docs/assets/ddl-studyleaf.webp)

# DDL StudyLeaf · 2.1.0-rc.1

**公开源码版 · 自编统计题与图卡。** 不附真实课程、访问地址、账号或用户记录。界面中的旧科目名称用于兼容授权范围，不代表收录对应教材。

[快速上手与新增课程](docs/start.md) · [云端部署](docs/cloud.md) · [换机与恢复](docs/restore.md) · [排错](docs/support.md) · [24 章原教程](docs/README.md) · [安全边界](SECURITY.md)

## 五分钟体验

- 不装软件：双击 `apps/study/index.html`。做一道题、点错题重练，再导出进度。
- 验证授权：安装 Node.js 24，Windows 双击 **启动管理系统.cmd**，选 02（回车只装核心）→ 04。也可在项目目录执行：

```powershell
npm ci --ignore-scripts
npm start
```

保持终端开着。打开它打印的管理员地址，粘贴一次性口令；口令失效时在终端按回车。批量生成一张「统计自习室」码，用学生入口输入该码和 `23临床示例`。刷新后检查免登录，再到后台冻结，重新访问。演示只监听本机，每次启动都新建临时数据库、口令及测试码；结束后丢弃，不能代替正式数据库。不要使用真实姓名或生产码。

![本机模拟星空练习激活页](docs/assets/activation.png)

## 工程结构

| 模块 | 职责 |
|---|---|
| `functions/review-lab/` | HTTP 学生端、主管、协管、会话、私有资源校验和缓存。云端使用 CloudBase SDK。 |
| `db/` | PostgreSQL 迁移与 RPC；单科、多选、旧双科、浏览器限额、换绑审核、冻结与撤销。 |
| `examples/`、`fixtures/` | PGlite 本机服务、合成题库和图卡；与生产共用 HTTP 处理器和 SQL。 |
| `tools/`、`operators/` | 图形管理工具、Windows 密钥保护、科目登记、内容打包、增量上传和回滚、CLI 锁。 |
| `apps/`、`docs/` | 统计自习室、教程源文件与静态站。`npm run build` 生成 `dist` 和离线手册；**不发布后端或实际课程**。 |
| `tests/`、`scripts/` | 接口、浏览器、共享出口、合成课程和恢复用例。`py -3 scripts/check.py` 核查 Git 索引。 |

新科目按稳定 ID 管理，网址只是入口。**旧 `all` 只等于 `im` 和 `gyn`**，不会因新增课程而扩权。旧课保留原有存储键和进度格式。每码默认 3 席、2 次管理员审核解绑；手工调整会改变余额。默认每批最多 50 码。HTTP 页面不存储；可缓存资源先校验授权再判断 ETag。

## 验证和升级

Windows 选 02 → Y 安装完整依赖，然后 15。分项：`npm test`、`npm run test:campus`、`npm run test:ui`、`npm run test:study`、`npm run test:docs`（最后一项先 build）、`.\.venv\Scripts\python.exe -B -m unittest discover -s tests`。WebKit 测试不等于真机 Safari；本机内存 PostgreSQL 不等于多实例生产压测。仅在预发布验证通过后再考虑更新服务。

`git pull --ff-only` 后重新运行 `start.ps1`，按提示更新依赖与核对模板。菜单只比对本地锁和 SQL 文件，14 是手动只读检查，不自动迁移。版本以 `package.json` 和 [CHANGELOG](CHANGELOG.md) 为准。初版 24 章保留用于学习，旧目录、价格示例、旧命令及验证数字不作为当前部署依据。

[MIT](LICENSE) · [第三方清单](THIRD_PARTY.md)

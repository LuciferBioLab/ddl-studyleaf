![DDL StudyLeaf · 把期末复习做成一张 HTML 网页](docs/assets/ddl-studyleaf.webp)

# DDL StudyLeaf　期末复习自习室

**2.1.0-rc.1 · 公开候选版**　用一张 HTML 练习、记录错题、安排考前复习。需要给同学分科发码时，可以在本机体验管理后台，再决定要不要部署授权服务。

[**下载自习室 HTML**](https://github.com/LuciferBioLab/ddl-studyleaf/raw/refs/heads/main/apps/study/index.html)　·　[**离线图文手册**](https://github.com/LuciferBioLab/ddl-studyleaf/raw/refs/heads/main/docs/DDL-StudyLeaf-Guide.html)　·　[**完整项目 ZIP**](https://github.com/LuciferBioLab/ddl-studyleaf/archive/refs/heads/main.zip)　·　[**24 章实战**](docs/README.md)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLuciferBioLab%2Fddl-studyleaf)　部署公开自习室和教程，不含管理后台、私有课程或真实账号。

## 先选一个入口

| 你想做什么 | 打开哪里 |
|---|---|
| 自己复习，不安装开发工具 | 下载单页 HTML，用浏览器打开。选考试日，做错第一题，再点「待复习」 |
| 在 Windows 上管理科目 | 完整解压项目，双击根目录 **启动管理系统.cmd**。[菜单说明](docs/start.md) |
| 把自己的 HTML 做成新课程 | 菜单 07 导入，04 → Y 预览。先在本机试答、刷新和恢复进度。[接入步骤](docs/start.md) |
| 从旧电脑迁移 | [先备份原密钥和外部资料](docs/restore.md)，再在新机恢复。已有环境不要初始化 |
| 发布或更新课程 | [云端操作](docs/cloud.md) · [资料版本与回滚](docs/materials.md) · [故障排查](docs/support.md) |

## 五分钟跑通管理系统

安装 Node.js 24。Windows 在主菜单选 **02**，按回车只装核心依赖，再选 **04**。也可在解压后的项目根目录运行以下命令。

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm start
```

1. 打开终端打印的**管理后台**，用该终端生成的一次性口令登录。口令过期时在原终端回车。
2. 批量生成一张「统计自习室」码。打开同一终端给出的**学生入口**，输入测试码和虚构姓名 `23临床示例`。
3. 答题后刷新，观察登录状态和记录。回到管理后台冻结该码，再访问学生页确认权限已失效。

每次启动都使用新的本机端口与临时数据库。按 Ctrl+C 后演示授权失效。不要往演示里填真人信息或生产码。

![本机合成课程激活页](docs/assets/activation.png)

### 2.1 的使用变化

- **按科目 ID 管理**。更改分享入口不改变科目身份。旧双科授权 `all` 只覆盖 `im` 和 `gyn`，新增科目需要单独授权。
- **分配管理权限**。主管可以向协管分配指定范围。每码默认 3 个浏览器名额和 2 次审核解绑，每批最多 50 张码。
- **私有数据放在仓库外**。外部目录由 `STUDYLEAF_HOME` 指定，或使用启动菜单显示的默认目录。Git 只保存示例模板和自编课程。旧科目名称用于兼容授权范围。
- **常用快捷脚本已归档到 [scripts/windows](scripts/windows)**。登录、升级、接入、更新和回滚可直接从该目录启动。保留根目录的主菜单和 PowerShell 启动器。

## 从网页到全班使用

| 学习路线 | 实战入口 |
|---|---|
| 01–05　复习卡与错题本 | [第一张卡](docs/01-html/03-first-page.md) · [保存进度](docs/01-html/04-records.md) |
| 06–10　公开分享 | [Vercel](docs/02-deployment/07-vercel.md) · [GitHub Pages](docs/02-deployment/08-pages.md) · [花生壳 Drop](docs/02-deployment/09-drop.md) |
| 11–15　授权服务 | [腾讯云 CloudBase](docs/03-cloudbase/12-cloudbase.md) · [多科授权](docs/03-cloudbase/13-database.md) |
| 16–19　校园网优化 | [第 37 次激活](docs/04-optimization/16-campus-network.md) · [两层限流代码](docs/04-optimization/17-rate-limit.md) · [微信访问排查](docs/04-optimization/18-connection.md) |
| 20–22　尽量省钱与长期维护 | [免费额度估算](docs/05-maintenance/20-budget.md) · [回滚演练](docs/05-maintenance/22-rollback.md) |
| 23–24　验收与交付 | [本机完整演示](docs/06-reproduction/23-local.md) · [班群发布前检查](docs/06-reproduction/24-launch.md) |

## 仓库地图

```text
apps/         自习室和教程界面
docs/         六篇教程、当前操作手册、截图和历史证据
examples/     本机服务、最小网页和合成课程
fixtures/     本机授权测试使用的图卡
functions/    学生端、主管、协管、会话和私有资源处理
db/           PostgreSQL 迁移与授权函数
tools/        资料导入、发布、备份、静态站构建与校验
operators/    管理工具依赖清单与锁文件
scripts/      Windows 快捷操作、提交检查和密钥迁移辅助
tests/        单元、集成、浏览器与管理工具测试
```

## 验证和升级

```bash
npm run dev
```

在浏览器打开终端显示的本机网址，体验教程搜索和用量计算。`npm run build` 生成公开站点 `dist/`。在 Windows 上选 02 → Y 安装完整依赖，选 15 验证。共享出口实验 `npm run test:campus` 模拟 300 位学习者顺序激活和复访，不能据此推算并发容量。

升级前备份仓库外的配置、主管密钥、原始课程和云端数据。Git 用户运行 `git pull --ff-only` 后重新启动主菜单，ZIP 用户解压到空目录。菜单 14 只读检查，不会自动迁移数据库。真实部署前先在隔离环境验证。

[测试范围](docs/testing.md) · [安全边界](SECURITY.md) · [版本记录](CHANGELOG.md) · [贡献指南](CONTRIBUTING.md) · [第三方依赖](THIRD_PARTY.md) · [MIT](LICENSE)

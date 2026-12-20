# 从电脑上的 HTML 到可分享的复习页

[首页](../README.md) · [开发教程](html.md) · [受保护课程部署手册](deployment.md) · [更新与回滚](materials.md)

| 你准备给谁看 | 使用的文件 | 运行方式 |
|---|---|---|
| 自己复习 | `apps/study/index.html` | 打开本地文件，或启动固定地址的本机服务 |
| 所有人都能看的自编练习 | 同一份单文件 | GitHub Pages 静态发布 |
| 仅限已授权学习者的课程 | 经审核的课程包、授权函数和私有存储 | 独立的 HTTPS 服务与数据库 |

公开代码库里的文件会被所有人看到。即使网页发布只复制一个文件，也无法保护已经提交进仓库的真实题目。

## 1　先在本机验收

独立自习室没有外部依赖。若浏览器限制本地文件存储，在项目根目录运行下列命令，只提供 `study` 子目录。

```sh
python -m http.server 5173 --bind 127.0.0.1 --directory apps/study
```

访问 本机自习室 `http://127.0.0.1:5173/`。选日期、做错一题、导出记录、刷新并打开「待复习」。关掉终端会停止服务。下一次沿用相同地址和浏览器。用 `localhost` 替换 `127.0.0.1` 也会改变存储来源。

要体验带激活码的版本，另开一个终端，使用 Node.js 24.11 或更高版本。

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm start
```

这里打开的是两门合成课程。输入终端中的临时码，试一次跨科拒绝，再用对应科目激活。另开管理页撤销该码，刷新学习页验证。服务只监听回环地址，重启时授权数据清空。不要转发演示端口。

## 2　发布可公开的练习

首次在 Settings → Pages 选择 GitHub Actions。[主分支自动发布](../.github/workflows/pages.yml)复用[项目检查](../.github/workflows/checks.yml)，只上传构建后的公开站。也可手动重发。见 [Vercel 一键部署](02-deployment/07-vercel.md)、[Pages 配置](02-deployment/08-pages.md)和[花生壳 Drop 更新](02-deployment/09-drop.md)。打开部署记录中的实际网址，检查首页、自习室、刷新、导出及下载。回退时先审阅差异。

```sh
git log --oneline -- apps/study/index.html
# 先把下面的占位值换成已核对的提交编号
git restore --source=已核对的提交编号 -- apps/study/index.html
git diff -- apps/study/index.html
```

如果发现真实资料或密钥进入了公开提交，应先暂停分发、撤销泄露凭据并按[安全说明](../SECURITY.md)处理。仅把最新网页换掉无法撤回历史副本。

## 3　受保护课程如何部署

先读[原工程复盘](retrospective.md)，特别是匿名访问返回成功却暴露答案的案例。下图画的是单科授权流程。网页静态托管不能执行下面的数据库操作。

```mermaid
sequenceDiagram
    participant 学生
    participant 服务 as 授权服务
    participant 库 as 数据库
    participant 桶 as 私有文件存储
    学生->>服务: 首次打开课程
    服务-->>学生: 401 与激活界面
    学生->>服务: 提交本科激活码
    服务->>库: 核对科目、有效期与浏览器名额
    库-->>服务: 建立会话
    服务-->>学生: 写入本科会话
    学生->>服务: 请求首页、题目分片或插图
    服务->>库: 校验当前权限
    alt 未授权或已撤销
        服务-->>学生: 拒绝交付
    else 已授权且缓存有效
        服务-->>学生: 304
    else 已授权且需要新内容
        服务->>桶: 读取当前版本的文件
        服务-->>学生: 200 与私有内容
    end
```

以下命令仅生成或校验本地示例。使用 Python 3.12 或更高版本。浏览器测试还需要在项目根目录安装上述 npm 依赖。

```sh
python -m pip install -r requirements.txt
python -B -m tools.materials.samples
python -B -m tools.materials.source_check
python -B -m tools.materials.materials
python -B -m deploy.oray.build_entry im
python -B -m deploy.oray.build_entry gyn
```

两科各有两道题，适配后合计 20 个受保护文件。生成的两个入口压缩包各自只含一个 `index.html`。默认链接的 `.invalid` 是不可用的占位域名，不能分发。

**实际写云端前**，逐项执行[部署手册](deployment.md)中的环境核对、数据库迁移、本机密钥保管、函数与网关配置。原脚本面向 Windows 和特定云开发套餐，不能直接在任意主机上套用。先验证合成资料，线上真实资料保留在仓库外。

| 验收时机 | 实际要查什么 | 失败时怎么做 |
|---|---|---|
| 还未发码 | 匿名请求首页、脚本、图片均拿不到课程内容 | 停止分发，核对桶策略、公共路径和缓存 |
| 首次发码 | 只允许本科，管理页与学习页权限分离 | 检查科目标记、来源与会话范围 |
| 更新前后 | 题号不复用，旧浏览器可导出并导入进度 | 先保留旧快照，修复格式再重试 |
| 撤销后 | 新请求即使带旧缓存标记也被拒绝 | 检查授权是否先于缓存命中 |
| 发布后抽查失败 | 旧版本指针可恢复，入口只指向安全版本 | 暂停发码，按[回滚手册](materials.md)恢复并复测 |

日常工作按[管理手册](operations.md)处理。课程快照、授权备份、学习记录是三种不同的数据，恢复一项不会恢复另两项。

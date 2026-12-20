# 部署参考：先本机，后隔离测试环境

[首页](../README.md) · [更新资料](materials.md) · [安全说明](../SECURITY.md)

**只为了看效果，请停在 `npm start`。** 下面记录的是原项目所用的特定云端结构，不是通用的一键部署承诺。公开版未使用真实账户重新部署，云端写操作、套餐可用性、域名和网关策略需要在你自己的环境复核。切勿把正式环境作为初次试验目标。

## 1. 分清两层服务

- 原项目用花生壳 Drop 做静态分享站。它只承载一个页面：学习链接和旧浏览器记录导出。它没有访问私有存储所需的秘密。也可以在符合要求的自有 HTTPS 来源直接访问受保护首页，免去这一步。
- 腾讯云 CloudBase 上的授权、管理、主页、脚本和图片由同一个 HTTPS 来源的 `/review-lab` 服务处理。不要用跨站 iframe、公开桶或把凭证放在 URL 里来省掉会话设计。
- 参考 [CloudBase 默认域名限制说明](https://docs.cloudbase.net/service/alias)。默认域名按开发测试处理，可能有中间页等限制；需要生产分发时应单独满足平台和域名要求。**小范围、免费或不收费不等于平台规则自动豁免。** 无法满足时保留本机成果，暂停上线。

## 2. 环境和配置

发布工具针对 Windows、带 Tk 的 Python 3.12+、Node.js 24.11+、官方 CloudBase CLI、已登录的操作者和一套独立数据库/存储环境。运行 `npm ci --ignore-scripts`、`python -m pip install -r requirements.txt` 和 `npx playwright install chromium webkit`。Windows 启动文件使用 `py -3`，请确保同一解释器已装依赖。在虚拟环境内也可直接运行相应 Python 文件。

[配置模板](../deploy/cloudbase/cloudbaserc.example.json) 不含可用账户。`tools/shared/settings.py` 默认环境不可用。脚本从当前进程读取下面的变量，不自动载入 `.env`。不要把真实值写进 Git、问题讨论、截图或终端录屏。

| 名称 | 含义 |
|---|---|
| `REVIEW_GATE_ENV` | 自己拥有的隔离环境 ID；只接受受限小写标识 |
| `REVIEW_GATE_ORIGIN` | 实际提供学习页的 HTTPS 来源，不含路径和尾斜杠。**不是**分享页 URL |
| `REVIEW_GATE_CONFIRM` | 精确写入同一环境 ID 才允许调用云工具，不是密码；操作结束后从当前环境移除 |
| `REVIEW_GATE_TCB_JS` | Windows 若只找到 `.cmd` 包装器，用此变量指定已核实的官方 CLI JavaScript 入口；不接收拼接命令 |
| `REVIEW_CHROMIUM`、`PLAYWRIGHT_BROWSERS_PATH` | 可选，分别指定本机 Chromium 可执行文件和已安装的测试浏览器目录 |

**工具主动限制环境**：[cloud.py](../tools/shared/cloud.py) 与 [database.py](../deploy/cloudbase/database.py) 检查环境、地域、体验套餐、自动续费和超额开关、数据库、云函数后端及用量快照。原配置还写死 3,000 点与停止阈值等判断。这些数字是当时项目的约束，不是当前定价承诺。即使用量检查通过，延迟账单也可能导致偏差。发现不一致先停止、对照官方控制台，不要为了通过而取消保护或开启额外计费。

## 3. 只在新环境执行的顺序

以下是**逐步核对清单**，不是要连续执行的一键脚本。每一步审查返回结果。初始化会创建命名空间、私有桶和函数，发布命令会修改云环境。已有项目请先单独备份并审阅迁移差异，不要直接重新初始化。

1. **只读核对**：设置以上变量后执行 `python -m tools.shared.cloud`。核实目标来源确实归属同一环境，有 `anon`、`authenticated`、`service_role` 和预期的存储模式；检查没有同名业务。确认 CLI 版本及其输出结构与工具匹配。
2. **数据库**：仅空环境按顺序运行 `python -m deploy.cloudbase.database 01-init`、`python -m deploy.cloudbase.database 01b-swaps`、`python -m deploy.cloudbase.database 02-api`、`python -m deploy.cloudbase.database 03-slots`。顺序和 [apps/demo/server.cjs](../apps/demo/server.cjs) 相同。首个脚本拒绝已有命名空间。检查行级安全、角色授权以及 `review-lab-private` 非公开，不要给匿名角色加读策略。无参数执行 `database.py` 会写入用量快照，不是只读检查。
3. **本机密钥**：`python -m tools.shared.vault` 使用 Windows 当前账户保护服务主密钥，保存在本机应用数据下的 `ReviewGateOSS/<环境>`，不沿用原项目目录。`python -m deploy.cloudbase.deploy rotate-test-key` 是针对该版本的一次性**测试服务密钥创建**流程，会实际创建云端凭据，不是通用定期轮换器。审阅权限、有效期、保管和吊销方案后再做。主密钥和云服务凭据是两种不同东西，不能随意重新生成前者，否则管理口令及旧授权备份可能无法使用。
4. **临时准备 SDK**：在项目根目录的 PowerShell 中执行下方本机命令，不要向仓库提交 `node_modules`。

```powershell
New-Item -ItemType Directory -Force -Path .private/sdk | Out-Null
Copy-Item backend/functions/review-lab/package.json,backend/functions/review-lab/package-lock.json .private/sdk/
npm ci --prefix .private/sdk --ignore-scripts --no-fund --no-audit
```

5. **演示文件与函数**：先 `python -m deploy.cloudbase.deploy fixtures`，只准备六份合成文件。再 `python -m deploy.cloudbase.deploy create`。脚本在临时目录组装函数，使用 `LAB_SERVER_KEY` 和 `LAB_SEAL_KEY` 对应的模板变量，运行时接收 `CLOUDBASE_APIKEY`、`LAB_SEAL`、`LAB_ORIGIN`。核对云端配置是否正确解析，不要输出值。只有已存在且经确认的函数才走 `update`；更新资料不需要这条命令。
6. **网关**：`python -m deploy.cloudbase.deploy route` 只适用于无现有路由、且来源和默认测试域名严格一致的情况。其他网关配置须单独审阅，不自动覆盖。检查 HTTPS、可信代理来源头、同源 POST、Cookie 属性以及错误状态不会被 CDN 或网关改成公开缓存。静态域名不能取代动态函数。
7. **抽验**：用自己的隔离测试码验证匿名、授权、跨科拒绝、撤销后条件请求和管理员登录。先用合成资料，不要在共享托管入口跑批量脚本。完整测试留在回环地址。

### 首次放入有版本号的合成资料

只有上述步骤均完成、两科均为空且准备实际写入时再做。普通「更新复习资料」可以初始化空的妇产科资料库；内科需要显式标记首次导入。下面是项目根目录中用 Python 调用的最小例子。一次只处理一科，先读代码再运行，不是本机演示步骤。

```python
from pathlib import Path
import sys
from tools.materials.publish import Library

subject = 'im'  # 第一次初始化内科空库
lib = Library(subject, initialize_im_test=True)
try:
    lib.publish(Path('examples/courses') / subject,
                confirm=lambda text: input(text + '\n输入 PUBLISH 确认：') == 'PUBLISH')
finally:
    lib.close()
```

此后使用[资料更新工具](materials.md)。一旦有当前版本，服务会从该科私有版本清单加载，而不是从内置的六份教学样本加载。存在性探测和权限抽样不能代替真实浏览器少量验收。

## 4. 保留旧分享地址时的操作边界

`python -m deploy.oray.build_entry im` 或 `python -m deploy.oray.build_entry gyn` **只在本机生成** `.private/entries/<科目>-entry.zip`。默认的 `.invalid` 指向占位域名，不可分发。每份归档应只有一份 `index.html`。通过 `REVIEW_GATE_ORIGIN` 设置已批准的学习来源后重建；`tools/shared/subjects.py` 中的分享地址是示例登记值，不会触发线上写入。

原项目根据[贝锐静态托管资料](https://service.oray.com/question/57314.html)和本机官方工具，使用已有资源的 `file-hosting update` 路径。公开版不包含可直接修改原站的批量脚本。具体参数以安装版本 `file-hosting update --help` 为准。核对顺序如下：

1. 确认平台允许所选内容和使用方式。资源受限时先联系平台，不通过换名或跳转绕过限制。
2. 同时对照资源 ID、账户归属、完整 URL、当前文件摘要和可恢复备份。不要只看文件名，不要把粘贴在链接后的汉字也当作地址。
3. 在隔离站点验证公开包不含资料、链接指向正确科目、原页面可导出旧进度。确认新站可用后才允许定向更新既有资源。不要删掉再重建。
4. 低频验证地址和预期入口字节，抽查旧版全文、脚本、图片无法再从公开路径获得；云端未授权访问应拒绝。若有遗漏，暂停分发并修复。必要时恢复**上一个安全入口**或临时停用，不得重新上传包含题库的公开包。

## 5. 维护边界

管理员电脑关机不会停止已独立运行的云服务；`npm start` 演示则一定会停。云端仍受凭据、环境、域名、流量和服务状态影响。到期前盘点主密钥托管、服务凭据替换、函数验证和旧凭据吊销。测试凭据创建函数有固定名称和防重复保护，不能重复运行当作续期。对真实环境应制定独立的密钥托管与灾备计划。

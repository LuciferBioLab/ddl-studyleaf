# 在腾讯云 CloudBase 上准备隔离环境

公开练习无需本章。以下操作围绕原项目用过的 CloudBase 服务，建议先跑第 23 章，确认合成课程正常再接云端。

## 准备 Windows 工具

在[腾讯云开发控制台](https://console.cloud.tencent.com/tcb)核对账户，选择可用的隔离测试环境。如果需要新建，先看套餐和到期规则。原工具要求上海地域、体验套餐、PostgreSQL、云函数与存储，关闭自动续费及超额付费。若控制台已无同等免费套餐，保留本机成果，别盲目开通付费服务。

安装 Node 24.11+、带 Tk 的 Python 3.12+。使用官方 CLI 登录当前账户。Windows 遇到命令包装器时按[部署附录](../deployment.md)设置官方 CLI 的 JS 入口。

```powershell
npm install -g @cloudbase/cli
tcb login
python -m pip install -r requirements.txt
npm ci --ignore-scripts
npx playwright install chromium webkit
```

## 只读检查

从控制台 HTTP 访问服务复制学习来源。它不能带路径，末尾不加斜杠。下面的变量只存在于当前终端。

```powershell
$env:REVIEW_GATE_ENV = Read-Host '隔离环境 ID'
$env:REVIEW_GATE_ORIGIN = Read-Host '学习站 HTTPS 来源'
$env:REVIEW_GATE_CONFIRM = Read-Host '再次核对并输入环境 ID'
python -m tools.shared.cloud
```

核对返回的环境、地域、套餐到期时间、账期和用量。脚本拒绝配置差异时先核对 CLI 版本和实际套餐。不要把终端输出原样贴进公开问题。

[默认域名可能有访问中间页](https://docs.cloudbase.net/service/alias)。先在自己的设备实测，生产分发另行满足域名和平台要求。

[查看实现 · tools/shared/cloud.py](../../tools/shared/cloud.py) · [全部章节](../README.md)

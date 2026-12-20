# 云函数怎样把私有文件交给正确的人

浏览器从同一 HTTPS 来源请求课程、脚本和插图。函数检查科目、设备、会话、有效期和撤销状态，再按当前版本读取私有对象。把存储桶改成公共可读会破坏这一条路径。

## 准备服务凭据和依赖

只在已完成第 13 章的 Windows 隔离环境执行。第一条在本机用当前 Windows 账户保护主密钥。第二条会在云端创建一次性流程使用的测试服务凭据，已有凭据时停下核对。留存吊销和过期处理方案。

```powershell
python -m tools.shared.vault
python -m deploy.cloudbase.deploy rotate-test-key
New-Item -ItemType Directory -Force -Path .private/sdk | Out-Null
Copy-Item backend/functions/review-lab/package*.json .private/sdk/
npm ci --prefix .private/sdk --ignore-scripts --no-fund --no-audit
```

## 逐项部署

先检查 `review-lab-private` 私有策略。依次执行，每一步成功后再继续。最后一步仅适用于网关尚无路由且学习来源匹配默认域名的测试环境。

```powershell
python -m deploy.cloudbase.deploy fixtures
python -m deploy.cloudbase.deploy create
python -m deploy.cloudbase.deploy route
```

上传的是六个合成文件。函数为 `review-lab`，路由为 `/review-lab`。检查函数配置中三个运行时变量已经解析，不打印值。已有路由时手工核对网关，切勿强行覆盖。已有函数升级才用 `update`。更新课程走第 21 章。

首次测试用无痕窗口，确认匿名拿不到课程文件，输入测试码后才能看到插图。检查网关重写客户端来源头、HTTPS、Secure Cookie、同源 POST 策略和默认域名限制。

[查看实现 · deploy/cloudbase/deploy.py](../../deploy/cloudbase/deploy.py) · [全部章节](../README.md)

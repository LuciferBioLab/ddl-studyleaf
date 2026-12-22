# 在腾讯云 CloudBase 上准备隔离环境

仅做公开自习室不需要云账户。先在第 23 章用合成课程走通发码与撤销。已有正式环境请先做[备份和恢复](../restore.md)，不要执行空库初始化。

## 安装与配置

Windows 安装 Node.js 24、Python 3.14（带 Tk 和 py 启动器）和 Git。以下命令从仓库根目录执行，分别进入检查、依赖安装和配置菜单。

```powershell
.\start.ps1 01
.\start.ps1 02
.\start.ps1 03
```

02 选 Y 会安装锁定版本的管理工具和浏览器。03 回车只创建缺失的外部模板，再选 E 编辑。将 `envId`、`region` 和 `LAB_ORIGIN` 填入外部配置。学习来源只含 HTTPS 协议和主机，不带路径。真实值不要填到仓库示例里。

## 核对目标

```powershell
.\scripts\windows\登录腾讯云.cmd
.\start.ps1 14
```

在官方页面登录后，14 输入 Y 进行只读检查。核对账户归属、地域、套餐、数据库及额度。若返回的环境或计费规则不符合预期，停止操作并检查控制台。测试环境须独立，平台有费用风险。

[云开发默认域名限制](https://docs.cloudbase.net/service/alias)会影响手机访问。先按[运维手册](../cloud.md)核对网关策略。

[查看实现 · tools/cloud.py](../../tools/cloud.py) · [全部章节](../README.md)

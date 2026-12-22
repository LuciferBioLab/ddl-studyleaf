# 从一张 HTML 到全班的期末自习室

## 2.1 操作手册

| 现在要做什么 | 去哪里 |
|---|---|
| 第一次启动、导入单页或接入新科目 | [Windows 菜单与本机演示](start.md) |
| 已有系统换电脑、迁移密钥或恢复备份 | [先在原电脑备份](restore.md) |
| 建立隔离测试环境、发布函数或更新入口 | [云端部署和静态分享](cloud.md) |
| 排查错误、升级或回退 | [运行维护](support.md) |

以下 24 章按学习顺序排列。历史数据只说明原工程的测量结果，正式操作以本页上方的 2.1 手册为准。

[返回项目](../README.md) · [参考附录](appendix/README.md)

## 做一张复习页

- [01　为什么我选一张 HTML 复习](01-html/01-start.md)
- [02　把课件变成能检验理解的题](01-html/02-cards.md)
- [03　手写第一张会判分的复习卡](01-html/03-first-page.md)
- [04　第一次答错，第二次答对，明天还练吗？](01-html/04-records.md)
- [05　手机上能单手完成一次练习吗？](01-html/05-mobile.md)

## 分享给全班

- [06　为什么同学点开我的链接却连不上？](02-deployment/06-localhost.md)
- [07　点一次部署，获得自己的自习室](02-deployment/07-vercel.md)
- [08　让 GitHub 在合并后自动发布](02-deployment/08-pages.md)
- [09　花生壳 Drop 怎样保留班群里的旧链接](02-deployment/09-drop.md)
- [10　公开练习、班群分享和私有课程怎么选](02-deployment/10-hosting.md)

## 接入分科授权

- [11　一次 HTTP 200 为什么意味着失败？](03-cloudbase/11-private.md)
- [12　在腾讯云 CloudBase 上准备隔离环境](03-cloudbase/12-cloudbase.md)
- [13　一张码、三个浏览器和两次换绑](03-cloudbase/13-database.md)
- [14　云函数怎样把私有文件交给正确的人](03-cloudbase/14-function.md)
- [15　给一个班发码，先拿两张试试](03-cloudbase/15-admin.md)

## 校园网与性能

- [16　为什么第 37 个同学激活失败？](04-optimization/16-campus-network.md)
- [17　两层限流怎样配合才不误伤同学](04-optimization/17-rate-limit.md)
- [18　微信打不开，先找出卡在哪一跳](04-optimization/18-connection.md)
- [19　同学点开链接到底要等多久？](04-optimization/19-performance.md)

## 用量与维护

- [20　怎么尽量白嫖，又不被超额费用吓一跳](05-maintenance/20-budget.md)
- [21　只改了一道题，怎么保住全班的错题本？](05-maintenance/21-update.md)
- [22　发布后检查失败，如何回到上一版](05-maintenance/22-rollback.md)

## 完整复现

- [23　本机跑通两科授权和管理后台](06-reproduction/23-local.md)
- [24　从空环境到发出第一条班群链接](06-reproduction/24-launch.md)

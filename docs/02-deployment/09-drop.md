# 花生壳 Drop 怎样保留班群里的旧链接

周一把地址发进群，周三发现答案错了。最省事的是同学继续点原收藏，所以要区分第一次发布和更新原资源。

## 第一张公开网页

打开[贝锐静态托管说明](https://service.oray.com/question/57314.html)，按官方 Drop 入口拖入公开的单文件 HTML。登录认领，保存资源 ID 和完整地址。CLI 方式可在仓库根目录运行以下两条命令，第二条会创建公开资源。

```sh
npm install -g @aweray/hsk-cli@0.11.25
hsk-cli file-hosting ./apps/study/index.html
```

## 保留原地址

核对登录账号、资源 ID、线上内容和备份。只对自己拥有且获准更新的资源操作。PowerShell 中先预演，再核对平台提示。

```powershell
$id = Read-Host '已核对的资源 ID'
hsk-cli file-hosting update ./apps/study/index.html --resource-id $id --dry-run
```

预演通过后，去掉 `--dry-run` 执行交互式更新。首次上传命令重复运行会新建资源。更新后从聊天记录点旧链接，检查改过的题和原浏览器记录。若失败，用相同 ID 恢复之前的安全版本。

## 换成受保护课程

先在[外部配置](../cloud.md)核对学习来源，并按第 12 至 14 章完成授权部署。从仓库根目录启动入口菜单。

```powershell
.\start.ps1 06
```

选 4 并核对科目，程序在仓库外的 `exports` 目录生成仅含 `index.html` 的 ZIP，不会自动上传。先查看文件内容，确认链接指向正确科目，再交给托管平台。选 3 仅修改本机映射，不会改远端资源或重新发码。保留旧地址前要核实旧站已不能匿名下载原资料。迁移域名前先在原浏览器导出进度。

[查看实现 · tools/onboard.py](../../tools/onboard.py) · [全部章节](../README.md)

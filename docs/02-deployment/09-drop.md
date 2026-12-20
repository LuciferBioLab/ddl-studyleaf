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

先完成第 12 至 14 章。把 `REVIEW_GATE_ORIGIN` 设为自己的学习来源，运行下面的入口打包命令。包内只能有一个入口 HTML。向下核对科目、同窗口链接、旧进度导出，默认的 `.invalid` 不可分发。

```powershell
python -m deploy.oray.build_entry im
python -m deploy.oray.update im --resource-id $id
```

第二步默认预演，确认资源后附加 `--apply` 才进入 CLI 更新。资料仍放在私有存储。若旧站受限，暂停更新并联系平台核查，不能把受限课件重新传到公开站。迁移域名前先在原浏览器导出记录。

[查看实现 · deploy/oray/update.py](../../deploy/oray/update.py) · [全部章节](../README.md)

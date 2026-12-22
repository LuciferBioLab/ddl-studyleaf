# 让 GitHub 在合并后自动发布

第一次上传时我可以手动发网页。但改一道解析就要重新打包上传，久了很容易把旧文件又发出去。把测试和部署串起来，每个页面就有了对应的提交。

## 首次启用

仓库 Settings → Pages → Build and deployment 选择 GitHub Actions。Fork 还要在 Actions 中启用工作流。检查默认分支为 main。启用后可以在 Actions 手动运行发布流程。未启用时，工作流仍会构建并提示“已构建但未发布”，发布任务会跳过。请以部署记录及实际访问结果为准。

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
```

这是触发器。完整工作流先复用检查任务，再把同一次构建的静态文件交给 Pages。PR 只做检查。发布权限只交给需要它的任务。

## 验证子路径

从部署输出复制实际网址，分别用桌面和手机打开教程、刷新深层章节、下载手册。项目网址通常包含仓库名，写死 `/study/` 会跳到域名根目录。网站使用相对路径。

```sh
npm run build
npm run test:links
```

工作流变绿但看到旧页，核对部署环境中的提交和地址。若线上验证失败，查看发布摘要并回退引入问题的提交，合并修复后触发重发。构建阶段失败时，线上版本保持原样。

[查看实现 · .github/workflows/pages.yml](../../.github/workflows/pages.yml) · [全部章节](../README.md)

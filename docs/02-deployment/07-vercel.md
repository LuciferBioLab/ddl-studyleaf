# 点一次部署，获得自己的自习室

[在 Vercel 导入 StudyLeaf](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLuciferBioLab%2Fddl-studyleaf)

## 第一次部署

1. 登录 Vercel 并授权自己的 Git 账号。确认创建的是自己的仓库副本。
2. 根目录保留仓库根，Node 选 24.x。构建命令和输出目录由仓库配置提供。公开版无需填写密钥。
3. 选择 Deploy。成功后打开平台分配的网址，再访问该网址下的 `study/` 和 `guide/`。
4. 在副本里改一条自编题的解析并提交默认分支，等新部署完成后刷新确认。用新浏览器确认没有带入别人的记录。

## 构建失败先在本机复现

```sh
npm ci --ignore-scripts
npm run build
npm run dev
```

本地访问 `http://127.0.0.1:5173/`。如果平台提示找不到输出目录，检查 Root Directory 有没有误选成自习室目录，再核对 `dist/index.html`。若题目没有更新，先核对部署对应的提交。需要撤回时在 Deployments 中选择上个已通过检查的部署，随后在 Git 修复源文件。

免费套餐的适用范围与用量以部署时账户为准。生成的站点可公开读取源文件中的所有题和答案。

[查看实现 · vercel.json](../../vercel.json) · [全部章节](../README.md)

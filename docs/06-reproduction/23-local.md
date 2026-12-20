# 本机跑通两科授权和管理后台

先在没有云账号的电脑完成一次闭环。安装 Node 24.11 以上的 24.x 和 npm，进入含 package.json 的项目根目录。

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm start
```

Windows 也可以双击 `deploy/windows/启动本地演示.cmd`。首次安装需联网，学习和授权均在本机。终端会显示两个临时码和一个短期口令。

## 一次验证四个结果

1. 按终端给出的内科链接输入内科码，选「乙」，查看图片。
2. 刷新页面，检查无需重复激活且答案仍在。切到妇产科试用内科码，应拒绝。再用本科码激活。
3. 打开终端中的管理页，输入一次性管理口令。若过期，在启动窗口按回车生成新口令。
4. 撤销内科码，再刷新两科。内科应被拒，另一科仍然可以打开。Ctrl+C 退出后临时数据库清空。

![激活后的合成示例](../assets/lesson.png)

## 接着跑资料和页面测试

```sh
python -m pip install -r requirements.txt
npx playwright install chromium webkit
npm run verify
```

Python 使用 3.12 以上版本。Linux 若提示缺库，用 Playwright 官方的系统依赖安装说明。端口占用时先关闭自己已经启动的演示实例。完整测试范围见[证据附录](../testing.md)。

[查看实现 · apps/demo/server.cjs](../../apps/demo/server.cjs) · [全部章节](../README.md)

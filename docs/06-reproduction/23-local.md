# 本机跑通两科授权和管理后台

本机演示只需要 Node.js 24 和 npm。从解压后的项目根目录执行下面两条命令。首次安装需要联网，演示使用临时数据库，不需要云登录。

```bash
npm ci --ignore-scripts --no-audit --no-fund
npm start
```

Windows 双击 `启动管理系统.cmd`，02 回车安装核心依赖，04 进入本机演示。每次重新启动时端口、管理口令和测试数据都可能改变。

## 先发码，再验证

1. 复制终端里的管理后台地址与一次性口令登录。口令过期，在同一终端按回车获取新的。
2. 批量生成一张「统计自习室」码，复制本次生成的测试码。
3. 打开同一终端的学生入口，填测试码与虚构姓名 `23临床示例`。做题并刷新，检查免登录和答题进度。
4. 在后台冻结该码，刷新学生页应被拒绝。协管工作台使用主管另行分配的权限。Ctrl+C 退出后，本机授权数据库会清空。

## 再跑浏览器用例

```sh
npx --no-install playwright install chromium webkit
npm run verify
```

完整 Windows 验证选 02 → Y 安装依赖，再选 15。涉及真实配置前，先看[新科目操作](../start.md)及[排错指南](../support.md)。

[查看实现 · examples/local.cjs](../../examples/local.cjs) · [全部章节](../README.md)

# 协作

请在独立分支开发，仅用虚构数据执行 `npm run verify` 和 Python 测试。不要在提交、截图、测试快照、工单或流水线日志里附上真实资料、地址、配置或用户信息。

## 提交前检查

按[验证手册](docs/testing.md)安装依赖并运行测试。修改教程时先同步离线版，然后用 git add 暂存已审阅的改动（含手册）。以下命令从暂存区生成校验清单，提交前请复核差异。

```sh
npm run build -- --sync
git add docs/DDL-StudyLeaf-Guide.html
python -B scripts/check.py
python -B scripts/manifest.py
git add SHA256SUMS
python -B tools/verify/verify_package.py
git diff --cached --stat
```

入口脚本放在 scripts/windows，根目录保留统一启动器。仅提交源码和可公开的合成示例，完整源码 ZIP 由 GitHub 生成。

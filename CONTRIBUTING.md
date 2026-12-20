# 参与贡献

先阅读 [README](README.md)、[安全说明](SECURITY.md) 和 [测试手册](docs/testing.md)。问题反馈请用合成资料，不提供真实学生、激活码、云环境或私有课程。

1. 说明实际场景、现有行为和预期行为。先给出最小的本机复现，尤其注明浏览器容器、是否清理过存储、使用哪个示例。
2. 改动尽量小。资料适配不要重建授权系统，视觉改动不要增加心跳或额外鉴权。增加科目须包含前后端与数据约束的完整变更。
3. 为改动添加回归测试。至少运行 `npm test`、`npm run test:campus` 和 `python -B -m unittest discover -s tests -p "test_*.py"`。涉及界面、缓存、进度或资料时再跑两项浏览器演练。
4. 提交前审查 `git diff --cached --stat`、`git diff --cached` 和所有图片。不要包含临时包、日志、本机配置、真实域名或步骤中生成的口令。
5. 在 PR 中说明已验证环境、未验证项和出现问题时的回退方法。仓库不会自动部署，也不要在 CI 里配置生产密钥。

文件使用 UTF-8。除 `.cmd` 使用 CRLF 外，文本使用 LF。`scf_bootstrap` 在类 Unix 平台保留可执行位。修改 `examples/fixtures/` 的字节后必须同步检查 `backend/functions/review-lab/manifest.json` 中的 SHA-256；不要用云端上传操作来刷新本机散列。发布快照内的 `SHA256SUMS` 不属于日常代码变更，需在新版本打包时重新生成。

# 历史数据与本次验收

初版的[复访计时](evidence/timings.json)、[公开入口切换摘要](evidence/cutover.json)和[早期校园网实验](evidence/campus-local.json)供对照。它们只反映当时的样本，不能说明当前平台费用或可承受的并发量。

在仓库根目录执行下列命令。第一条复算原始中位数，第二条用当前代码重跑本机共享出口实验。

```sh
python -B tools/verify/compare.py
npm run test:campus
```

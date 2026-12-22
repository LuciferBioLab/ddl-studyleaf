# 怎么尽量白嫖，又不被超额费用吓一跳

我把选答案、记错题和整理复习进度放在浏览器。真正需要服务端出面的时刻才消耗云端资源，例如核对激活码和交付私有文件。公开版下载后离线使用，省去后续访问。

## 算一笔班级的账

300 人，每人两科，每科第一次实际传输假设为 2 MB，首轮是 1.2 GB。试着把复习天数从 1 改成 7，然后把命中率改成零。下面的估算按十进制 GB 计算。

<!-- calculator -->

```js
const firstMB = students * subjects * sizeMB
const repeats = Math.max(0, visitsPerDay * days - 1)
const totalGB = firstMB * (1 + repeats * (1 - cacheableRatio * hitRate)) / 1000
```

示例假定一个人在每一天都复习每一科。浏览器网络面板中测压缩后的首次传输大小，命中率填能复用正文的请求比例。额外图片、版本切换、管理接口、存储和数据库费用另计。Drop 和 CloudBase 应分别看账单。

## 给脚本设一道停止条件

以下来自原工程的用量检查。`verify()` 还校验套餐、地域、续费及超额开关。

```python
def check():
    s=verify()
    cap=PLAN_CREDITS[s['type']]
    if (s['summary']['totalCredits']!=cap or s['summary']['totalCreditsValue']>cap*0.8 or s['summary']['totalReportValue']!=0):
        raise RuntimeError('余量不足或计费记录需要检查，已停止。')
    return s
```

工具从当前套餐读取预设额度。用量超过 80%、套餐总额变化或计费报告非零，就停止相关发布操作。以旧体验套餐 3,000 点为例，80% 为 2,400 点。此检查不会关闭运行中的云服务，账单也可能延迟。菜单 14 用于只读检查，定期核实平台的告警和到期状态。

[腾讯云开发](https://cloud.tencent.com/product/tcb)和[贝锐托管说明](https://service.oray.com/question/57314.html)提供产品入口。没有使用你的真实账单，未将任何示例单价或历史套餐视为当前免费承诺。

[查看实现 · tools/database.py](../../tools/database.py) · [全部章节](../README.md)

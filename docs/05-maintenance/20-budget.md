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
    if (s['summary']['totalCredits']!=3000 or s['summary']['totalCreditsValue']>2400 or s['summary']['totalReportValue']!=0):
        raise RuntimeError('余量不足或计费记录需要检查，已停止。')
    return s
```

当时工具要求总额为 3,000 点，已用超过 2,400 点或报告金额非零就停止相应发布操作。这不会自动关闭正在运行的云服务。账单有延迟，到期前检查实际控制台，设置告警。`python -m tools.shared.cloud` 只读查询，直接运行数据库模块则会写用量快照。

[腾讯云开发](https://cloud.tencent.com/product/tcb)和[贝锐托管说明](https://service.oray.com/question/57314.html)提供产品入口。没有使用你的真实账单，未将任何示例单价或历史套餐视为当前免费承诺。

[查看实现 · deploy/cloudbase/database.py](../../deploy/cloudbase/database.py) · [全部章节](../README.md)

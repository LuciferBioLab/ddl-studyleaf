# 两层限流怎样配合才不误伤同学

把 36 粗暴改成 600 会放宽未知码的尝试次数，还会撞上第二层。先把正常请求与无效尝试的计数范围画清楚。

## 应用层按操作分开

以下节选来自 HTTP 处理函数。时间窗口一分钟，预算按函数实例计算。网关必须覆盖来自客户端的转发头，否则来源判断不可信。

```js
const lim=mac(key,'rate:'+ip);
   // One shared network: 300 learners x 2 subjects plus retry headroom.
   // Only activation has a separate budget. The database still throttles incorrect codes.
   if(!admin&&op==='activate')limited('activate:'+lim,720);
   else limited(lim,250);
```

720 给同一出口的 600 次激活留出重试空间，250 给其他操作。多个实例各有自己的计数器，不能当成全站精确上限。

## 数据库按授权记录区分

[数据库函数](../../backend/database/02-api.sql)先查卡记录，再组合操作、出口摘要和可选的卡 ID。下面这段依赖函数局部变量，不能单独运行。

```sql
insert into limits as t(k,until_at,n) values (op || ':' || (arg->>'lim') || coalesce(':'||c.id,''),ts+interval '5 min',1)
    on conflict(k) do update set n=case when t.until_at<=ts then 1 else t.n+1 end,
    until_at=case when t.until_at<=ts then ts+interval '5 min' else t.until_at end returning t.n into hit_count;
   if hit_count > (case when op='login' then 12 else 36 end) then return '{"error":"limit"}'; end if;
```

已签发码有独立的 `c.id`。查不到的码共同落到空后缀，换一个未知值也不会得到新预算。五分钟窗口过期后从 1 重计。登录的上限是 12，激活是 36。

## 再测一种输入

```bash
python -B -m tests.integration.campus_examples
```

先按第 23 章装好依赖。它用两套有版本号的合成课程复测，检查科目、版本和题量。若只有一层修改生效，对照第 16 章的成功计数，先定位是 36、250 还是其他错误。遇到 429 停止自动重试。

[查看实现 · backend/functions/review-lab/index.js](../../backend/functions/review-lab/index.js) · [全部章节](../README.md)

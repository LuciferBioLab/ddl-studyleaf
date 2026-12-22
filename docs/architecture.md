# 架构与接口：沿着一次访问读代码

> 初版教程（v0.1）。新版操作和命令以仓库首页及新版运维手册为准。

[首页](../README.md) · [复盘](retrospective.md) · [资料格式](materials.md) · [安全边界](../SECURITY.md)

## 三条相互独立的路径

```mermaid
flowchart LR
  A[可选的静态分享入口] -->|用户点击| B[同一窗口的学习页]
  B -->|主页或新资源| C[Node HTTP 授权服务]
  C -->|检查绑定及当前版本| D[(PostgreSQL)]
  C -->|仅在授权后读取| E[(私有文件与版本清单)]
  B <--> F[浏览器本地学习记录]
  G[管理员] -->|一次性口令| C
  H[本机更新工具] -->|写入新对象| E
  H -->|只切换单科版本| D
```

- **授权数据**：`db/` 中 `rev_lab` 命名空间。`cards` 记录授权摘要、状态、科目、名额、期限和换绑余额；`devices` 记录浏览器标记摘要、会话摘要和最近访问；`staff`、`limits`、`audit`、`usage` 分别处理管理会话、限流、审计和用量快照。管理台不会把完整码作为检索字段公开。
- **资料数据**：`releases` 仅存科目、版本号和可用状态。索引与文件在私有存储，不在授权表内。每科最多一个 `active` 版本；`available` 表示允许原来打开的页面继续请求这个版本的文件。
- **学习数据**：保留原网页的 localStorage 键与序列化规则。授权服务不接收作答和错题历史。例外是使用者自己导出的本地文件，需要自己保管。示例里的两个最小练习用独立 `lab-demo-*` 键，不覆盖适配示例的记录。

## HTTP 流程

所有路径以 `/review-lab` 为前缀。下表以初版的 `im` 和 `gyn` 为例。2.1 支持 `gyn2` 和登记的新科目，`all` 仍只覆盖前两科，详见[多科授权](03-cloudbase/13-database.md)。POST 要求同源 `Origin` 和 JSON。学生浏览器不应直接向数据库或私有桶发送服务密钥。

| 请求 | 行为 |
|---|---|
| `GET /book/{subject}/index.html` | 无有效会话时返回不含题库的激活界面及相应错误状态；通过后返回学习页。分科直达没有额外预检 POST。 |
| `POST /api/activate` | `code`、`device`、`subject`。服务端校验格式、匹配摘要、核对科目和名额，绑定或复用浏览器，写入 HttpOnly Cookie。随后重新请求一次学习页。 |
| `GET /book/{subject}/text/*.js`、`pages/*` | 先按路径白名单解析，再查授权和清单；只有清单中存在的文件才能返回。已发布版本使用 `v/{version}/` 前缀固定资源。 |
| `GET /`、`POST /api/check`、`POST /api/logout` | 兼容旧选科入口和主动注销。注销销毁会话，不等于释放浏览器名额。 |
| `GET /admin`、`POST /api/admin/login`、`bye` | 管理界面可以打开，管理数据需独立的短时管理员会话。 |
| `POST /api/admin/{action}` | `list`、`issue`、`edit`、`revoke`、`freeze`、`unfreeze`、`unbind`、`reset`、`review`、`export`、`backup`、`restore`、`probe`。字段与校验以 [处理器](../functions/review-lab/index.js) 和 [SQL 函数](../db/02-api.sql) 为准。 |

```mermaid
sequenceDiagram
    participant S as 学生浏览器
    participant A as 资料服务
    participant D as 授权数据库
    participant F as 私有存储
    S->>A: GET 本科目首页
    alt 首次进入，无凭证
        A-->>S: 401 激活表单，不包含题库
        S->>A: POST 激活码、浏览器标记、科目
        A->>D: 核对并绑定
        D-->>A: 授权结果
        A-->>S: 成功并写入 Cookie
        S->>A: GET 同一首页
    end
    A->>D: 检查会话、状态、期限、科目与版本
    D-->>A: 授权通过及版本
    A->>F: 缓存未命中时取文件并校验摘要
    A-->>S: 受保护 HTML，禁止共享缓存
    Note over S: 已加载的答题与收藏仅在本页处理
    S->>A: GET 插图，附带上次 ETag
    A->>D: 重新检查授权和目标版本
    alt 仍有权限，文件未变化
        A-->>S: 304，无文件体
    else 仍有权限，文件有变动
        A-->>S: 200，私有文件
    else 已失效
        A-->>S: 拒绝，不返回 304 或原始文件
    end
```

## 为什么长期凭证和短期提示并存

[会话模块](../functions/review-lab/sessions.js) 将随机会话值、浏览器标记和可选签名提示放入同一个 Cookie。不同科目分别查 `rlLearn_im`、`rlLearn_gyn`，兼容 `rlLearn_all` 和旧版 `rlLearn`。主页访问或提示失效时可续写标称 365 天的 Cookie。浏览器自身的清理、隐私策略和授权到期仍可令会话提前失效。

15 分钟签名提示可省去一次从设备倒查授权编号的步骤；它**不跳过**当前状态、绑定、期限、设备会话和版本检查。正常签名过期时回落到完整查询。每次受保护的请求仍要访问数据库；有多个兼容凭证时可能多查一次。不要把这描述成离线通行或完全无数据库访问。

管理员短期口令由本机密钥生成，核验当前及上一时间窗，并在数据库中防重复使用。管理会话最长两小时，Cookie 限定在管理 API 路径。浏览器名额检查、绑定修改和换绑扣减在数据库函数内加行锁执行。管理员明文输入、授权备份和会话值都不应记录到公共日志。

## 缓存、网络与并发

- HTML 和 API 响应默认 `private, no-store`。脚本和图片 `private, no-cache, must-revalidate`，比较 ETag 前必须完成授权。脚本按客户端能力 gzip，带 `Vary: Accept-Encoding`；包含图片路径的单元按版本改写并派生对应 ETag。
- 单实例只缓存有限的内容字节（约 12 MiB）和版本索引（最多 8 份），不缓存「某人一直有权限」的判断。文件初次读取时核对内容摘要。
- 页面加载失败与无效凭证分开：临时服务错误可一次自动重试并显示手动入口；限流不自动反复提交。资源加载只在错误事件后重试一次，图片仍失败时提供手动按钮，脚本错误交还原页面处理。没有定时后台续签任务。
- 每次真实资料请求都可能写设备最近访问与频率信息。热卡、并发争抢、数据库连接池和函数冷启动仍需在自己的隔离环境评估。网关应覆盖客户端的来源地址头，不能信任任意转发头。应用层实例限速不等于集群全局上限。

## 哪些是演示专用？

[本机启动器](../examples/local.cjs) 使用内存 PGlite，模拟平台角色与存储桶元数据，载入实际 SQL。存储读取限制在 `fixtures/` 清单。它只接受 `127.0.0.1`、准确 Host 和同源请求，外层仅为本机 HTTP 移除 Cookie 的 `Secure` 标记。真实服务保持 HTTPS 与 `Secure`。不要将启动器当作生产部署，也不要给公网添加此例外。

[整包测试](../tests/whole.cjs) 使用确定性的授权替身，目的是遍历每个文件；[校园网测试](../tests/integration/campus.cjs) 使用真实 SQL，目的是检验授权规则。两者互补，不把替身当数据库验收。

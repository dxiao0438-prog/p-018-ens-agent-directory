# P-018 稳定托管：Cloudflare Worker

时间：2026-12-05 04:35–04:38 CST。目的：用一个长期稳定的公开 URL 替代
60 分钟就过期的 pinggy 免费隧道（两条隧道约 2026-12-05 05:28–05:30 CST
过期）。本届要求 live demo 链接在评审时仍可用，光视频不够格。

## 状态：已部署并验证通过（2026-12-05 05:21 CST）

- 老板 05:08 在设置里断开、05:14 左右重新授权后，连接拿到 Workers 权限：
  `GET /accounts/{id}/workers/scripts` 成功（列出既有 `dreamscape-site`），
  未动既有资源。注意：authorize-url 返回的 scope 只写 account:read +
  user:read，但实际调用 Workers 接口已通——重连确实拿到了权限。
- Worker `p-018-ens-agent-directory` 已部署（deployment_id
  `da2228cff2e043059ad1721275603a5c`），公开地址
  `https://p-018-ens-agent-directory.dxiao0438.workers.dev`。
  注意：刚部署完公开地址报 1042，原因是该 Worker 的 workers.dev 子域默认
  `enabled: false`，已用 `POST .../workers/scripts/{name}/subdomain
  {"enabled": true}` 打开（同时打开了 previews），随后 /health 通。
  部署脚本：`scripts/deploy-worker.py`（可重复部署）。
- crypto-price 上游已换：CoinGecko 从 Workers 边缘出口报 403（虚机出口正常，
  实测 $1523.04），改为 Coinbase exchange-rates 优先、CoinGecko 备用；
  Worker 实测返回 $1516.22（source coinbase），server/index.js 与
  worker.template.js 已同步改。
- 待办：链上 4 个名字的 agent-endpoint 记录与 agent-context 改为 Worker URL
  （已派更新员），提交的 live demo 链接用 Worker 地址；pinggy 隧道只作备份，
  约 06:01 过期后可停。

## 已备好的部署件（权限一到即可部署）

- `worker/worker.template.js`：Worker 源码模板（前端 + 端点合一）。
- `worker/build-worker.py`：构建脚本，把 `web/index.html` 以 JSON 字符串
  嵌进模板，生成 `worker/worker.js`（避免模板字面量 `${}` 转义问题）。
- `worker/worker.js`：已生成（27,948 字节），`node --check` 通过。

Worker 行为（与 `server/index.js` 逐项对齐）：
- `GET /` 与 `/index.html` 返回发现页 HTML，端点输入框默认值在请求时
  替换为 Worker 自身 origin（不再是 `http://localhost:8787`）。
- `GET /.well-known/agent.json`：`url` 与各 endpoint 均由请求 origin 实时
  推导，永远等于公开地址。
- `GET /health`、`/mcp/tools`、`POST /mcp`（initialize / tools/list /
  tools/call + `{"tool","args"}` 简写）、`POST /fleet/spawn` 均与原服务一致；
  spawn 保持诚实返回 501 `SIGNER_NOT_CONFIGURED`，Worker 里无任何私钥。

## 本地冒烟测试（2026-12-04 20:37 UTC，直接调 Worker 的 fetch handler）

- `GET /health` → 200 `{"ok":true,"time":"2026-12-04T20:37:52.512Z"}`
- `GET /.well-known/agent.json` → 200，`url` =
  `https://p-018-ens-agent-directory.test.workers.dev`（测试用 origin），
  `endpoints.mcp` 同源推导正确
- `GET /` → 200，端点输入框已替换为该 origin，页面内无 `localhost:8787` 残留
- `GET /mcp/tools` → 200，time + crypto-price 两条工具
- `POST /mcp tools/call time` → 200，实时 UTC
- `POST /mcp tools/call crypto-price` → 200，实时价 **$1538.08**
  （CoinGecko 现取；与此前 $1529.6 / $1521.3 不同，证实非写死）
- `POST /fleet/spawn` → 501 `SIGNER_NOT_CONFIGURED`（诚实）
- `GET /nope` → 404 `NOT_FOUND`

## 权限到账后的部署步骤

1. 老板重连 Cloudflare，授权时勾选 Workers 权限（`workers-scripts:write`）。
2. 查 workers.dev 子域是否启用：
   `GET /accounts/{id}/workers/subdomain`；未启用则
   `PUT /accounts/{id}/workers/subdomain {"enabled": true}`。
3. 用 `cloudflare execute` 上传（multipart，见 `execute --help` 示例）：
   `PUT /accounts/{id}/workers/scripts/p-018-ens-agent-directory`，
   metadata `{"main_module": "worker.js"}`，文件体为 `worker/worker.js`。
   只新建这一个 Worker，用默认 `*.workers.dev` 子域，不绑自定义域名，
   不动任何已有资源，免费档。
4. 用 curl 验证公开 URL：
   `https://p-018-ens-agent-directory.<子域>.workers.dev/health`、
   `/.well-known/agent.json`（`url` 须等于该地址）、`POST /mcp` 调 time
   与 crypto-price、前端 `/` 能加载。
5. 验证通过后，链上 `agent-endpoint[mcp]` 记录写这个 Worker URL（不要写
   pinggy 临时 URL），提交的 live demo 链接也用它。

# P-018 稳定托管：Cloudflare Worker

时间：2026-12-05 04:35–04:38 CST。目的：用一个长期稳定的公开 URL 替代
60 分钟就过期的 pinggy 免费隧道（两条隧道约 2026-12-05 05:28–05:30 CST
过期）。本届要求 live demo 链接在评审时仍可用，光视频不够格。

## 状态：被权限挡住，未部署，未改动任何东西

- 账号已确认：`Dxiao0438@gmail.com's Account`（单个账号，
  `8025271e6f15c706242f2063f2c595b1`），连接状态 connected。
- 该连接**没有任何 Workers 权限**：`GET /accounts/{id}/workers/subdomain`
  与 `GET /accounts/{id}/workers/scripts` 均返回 HTTP 403，Cloudflare 原文：
  “This connection was not granted a scope this endpoint accepts. Reconnect
  and grant one of: `workers-scripts.admin` / `workers-scripts.edit` /
  `workers-scripts.write` …”。
- 因此**无法部署 Worker**，除非老板重新走 Cloudflare 授权并勾选 Workers
  权限（`workers-scripts:write` 或 `edit` 即可部署；不要勾多余权限）。
  这一步须老板本人操作，本线不自行走授权流程。
- **Cloudflare 上未创建、未修改、未删除任何资源**（无 Worker、无 DNS、
  无 Zone 改动）。pinggy 隧道与本地服务未动，仍是当前 live demo 备份。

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

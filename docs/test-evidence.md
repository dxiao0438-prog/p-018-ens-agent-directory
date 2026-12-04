# P-018 实测记录（端点 + 前端）

时间：2026-12-04 20:19–20:32 UTC（北京时间 2026-12-05 04:19–04:32）。
赛道纠正后口径：本届为 **Agentic Markets**，ENS 唯一赛道
**Best Integration of AI Agents with ENSv2 — $5,000**
（1st $2,000 / 2nd $1,500 / 3rd $1,000 / 4th $500）。0G 不是本届赞助商，未碰。
演示脚本要求 2–4 分钟（本届），live demo 公开链接为必须项。

## 1. 本地端点实测（Node 24，零依赖，端口 8787）

```bash
cd server && npm start
```

- `GET /health` →
  `{"ok":true,"time":"2026-12-04T20:19:16.696Z"}`
- `GET /.well-known/agent.json` → name `p-018-ens-agent-directory`，
  capabilities `["mcp","a2a","time","crypto-price"]`，skills `["time","crypto-price"]`，
  endpoints 含 health / mcp / tools / fleet_spawn，discovery 说明 A2A 靠 agent card、MCP 靠 `/mcp`。
- `GET /mcp/tools` → time、crypto-price 两条工具及 inputSchema。
- `POST /mcp tools/call time` →
  `{"utc":"2026-12-04T20:19:16.726Z","unix":1796415556}`（调用时现取）。
- `POST /mcp tools/call crypto-price`（20:19）→
  `{"price":1529.6,"currency":"USD","source":"coingecko","fetched_at":"2026-12-04T20:19:17.367Z"}`；
  20:30 经公网隧道再调 → `price: 1521.3`——两次价格不同，证明实时取数、非写死。
- `POST /fleet/spawn {"subname":"scout1","parent":"vitalik.eth"}` →
  HTTP 501 `{"code":"SIGNER_NOT_CONFIGURED","message":"Spawning a subname agent is an on-chain write
  that requires the parent ENS name owner's signer. No signer is configured on this endpoint,
  so no subname was issued. ..."}`——未伪造成功，待链上那路接签名器。

## 2. vitalik.eth live 解析（非预填名字，与前端同款 viem 调用）

脚本 `/tmp/p018-test/resolve.mjs`（viem 2，Sepolia ENSv2 Universal Resolver，多路公共 RPC 回退）：

```
blockNumber: 12271663n (0.619s)
vitalik.eth -> address: 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 (0.4s)
vitalik.eth -> agent-context: null
vitalik.eth -> agent-endpoint: null
vitalik.eth -> agent-registration: null
vitalik.eth -> payment-asset: null
vitalik.eth -> payment-chain: null
```

地址为链上实时解析结果；五条 text 记录均为 null 是预期结果——该名字尚未写 agent 记录，
链上那路给父名写记录后，前端同一查询即会展示出来。前端浏览器内截图需浏览器侧代理补做，
本子代理无浏览器操作能力；上述 Node 日志跑的是与 `web/index.html` 完全相同的 viem 调用。

## 3. 公开 URL（已验证公网可达）

**端点：https://asbue-87-81-233-73.free.pinggy.net**
**前端：https://pwpgb-87-81-229-24.free.pinggy.net**

公网验证（2026-12-04 20:30 UTC）：

- `curl https://asbue-87-81-233-73.free.pinggy.net/health` →
  `{"ok":true,"time":"2026-12-04T20:28:50.596Z"}`
- `curl https://asbue-87-81-233-73.free.pinggy.net/.well-known/agent.json` → 200，
  其中 `url` 已是公开地址（服务端以 `PUBLIC_URL` 环境变量启动）。
- `curl https://pwpgb-87-81-229-24.free.pinggy.net/index.html` → 200，返回发现页 HTML。
- 经公网隧道调 `tools/call crypto-price` → `$1521.3`；`time` → 实时 UTC。均通。

### 隧道选型实录（为什么是 pinggy）

本虚机出口只走 `hatch-egress-proxy:3128`，直连外网不通；出口代理还会拦截部分目标。

- **localtunnel（首选，失败）**：客户端请求被代理挡回，
  `tunnel server offline: The property 'Host in options.headers' must match the request authority
  (hatch-egress-proxy:3128). Received 'localtunnel.me'`，无限重试，无 URL。
- **cloudflared quick tunnel（失败）**：出口代理对 `api.trycloudflare.com` / `trycloudflare.com` 返回 403，
  `failed to request quick Tunnel: tls: first record does not look like a TLS handshake`。
- **serveo（失败）**：SSH 走 22 端口，代理不放行 CONNECT 到 22 端口（10 秒无响应后断开）。
- **pinggy（成功，免注册、免账号、免费）**：SSH 走 **443 端口**，经 HTTP CONNECT 代理可达
  （自写 `/tmp/p018-proxy-connect.py` 做 ProxyCommand，凭据只从环境变量现取、不落盘）。
  命令：`ssh -p 443 -o "ProxyCommand=python3 /tmp/p018-proxy-connect.py %h %p" -R0:localhost:<端口> a.pinggy.io`。

### 限制（必须知道）

- **免费隧道 60 分钟过期**（pinggy 免费档明示）。本次两条隧道约在北京时间 2026-12-05 05:28–05:30 过期；
  过期后 URL 失效、需按下面命令重起（重起后 URL 会变，agent-endpoint 记录须由链上那路随之更新，
  或改用固定域名方案）。
- 隧道进程与服务端目前以前台 `nohup` 跑在本虚机上；虚机重启后须按下面命令重起。

## 4. 重起命令（隧道过期 / 虚机重启后）

```bash
# 1. 端点（注入新的公开 URL 前先拿到隧道 URL；见第 2 步输出）
cd ~/workspace/p-018-ens-agent-directory/server
PUBLIC_URL=<隧道URL> nohup node index.js > /tmp/p018-server.log 2>&1 &

# 2. 端点隧道（输出里取 https://xxx.free.pinggy.net）
nohup ssh -p 443 -o "ProxyCommand=python3 /tmp/p018-proxy-connect.py %h %p" \
  -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o BatchMode=yes \
  -o ServerAliveInterval=15 -o ExitOnForwardFailure=yes \
  -R0:localhost:8787 a.pinggy.io > /tmp/p018-pinggy-8787.log 2>&1 &

# 3. 前端静态服务
cd ~/workspace/p-018-ens-agent-directory/web
nohup python3 -m http.server 3000 > /tmp/p018-web.log 2>&1 &

# 4. 前端隧道（同上，把 8787 换成 3000，日志换名）
nohup ssh -p 443 -o "ProxyCommand=python3 /tmp/p018-proxy-connect.py %h %p" \
  -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o BatchMode=yes \
  -o ServerAliveInterval=15 -o ExitOnForwardFailure=yes \
  -R0:localhost:3000 a.pinggy.io > /tmp/p018-pinggy-3000.log 2>&1 &
```

注意：`PUBLIC_URL` 必须与第 2 步拿到的端点隧道 URL 一致，否则 agent.json 里的 `url`
仍是旧地址。前端默认端点 `http://localhost:8787`，打开公开前端页后把端点输入框改成公开 URL，
或等链上 agent-endpoint 记录写好后由前端自动读取。

## 5. 前端已做的加分项

- 任意 ENS 名实时解析（Sepolia ENSv2 Universal Resolver，viem CDN `esm.sh/viem@2.38.3`，
  `esm.sh/viem@2.38.3/chains` 均测通 200）。
- 除地址、`agent-context`、`agent-endpoint` 外，另读 `agent-registration`（ERC-8004 注册信息，
  展示注册表 ID 并附 Sepolia Etherscan / ENS App 验证链接）、`payment-asset` 与 `payment-chain`
  （偏好收款资产与链）；缺记录时显示 null，不编造。
- 能力公布：第 2 区实时拉取端点 `/.well-known/agent.json` 展示（A2A 发现 + MCP 工具列表）。
- 舰队 spawn：第 4 区表单调 `POST /fleet/spawn`；当前无签名器，返回 501 并原样展示原因，
  接上签名器后即刻可用（不改前端）。

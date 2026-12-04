# P-018 ENS Agent Directory — 端点 + 前端发现页

本地开发与免费公开托管尝试。零真钱、不绑卡、不用他人账号、不注册须实名/KYC 的服务。

本届赛事：**Agentic Markets**，ENS 唯一赛道 **Best Integration of AI Agents with ENSv2 — $5,000**
（1st $2,000 / 2nd $1,500 / 3rd $1,000 / 4th $500）。演示脚本要求 2–4 分钟，
live demo 公开链接为必须项（光视频不够格）。0G 不是本届赞助商。

## 公开 URL（Cloudflare Worker，稳定地址，前端 + 端点合一）

- **https://p-018-ens-agent-directory.dxiao0438.workers.dev**

链上 `agent-endpoint` 与 `agent-endpoint[mcp]` 记录已更新为该 Worker URL，2026-12-05 05:27 CST
经 4 笔交易更新并实读验证；各名 `agent-context` 里内嵌的 `endpoints.mcp` 也已一并刷新。
pinggy 临时隧道已作废：端点 `https://yellr-2a04-4e41-34-21a0--a8a7-a1a0.free.pinggy.net` 与前端
`https://jcepr-2a04-4e41-20-966--12fd-8966.free.pinggy.net` 约 2026-12-05 06:01 过期；
更早的 `https://asbue-87-81-233-73.free.pinggy.net` 与
`https://pwpgb-87-81-229-24.free.pinggy.net` 已随虚机重启过期失效。隧道重起方法见
`docs/test-evidence.md` 第 4 节（仅作备份；当前以 Worker 为准）。

## 目录结构

```
p-018-ens-agent-directory/
├── server/          # 最小 MCP/HTTP 端点（Node 24，零依赖，只用内置 http + 全局 fetch）
│   ├── index.js     # 全部接口实现，文件头有 README 式注释
│   └── package.json # scripts.start = node index.js
├── web/             # 前端发现页（静态 HTML+JS，无构建步骤）
│   └── index.html   # viem 经 CDN（esm.sh）加载，Sepolia Universal Resolver 实时解析
├── scripts/         # 链上脚本（另一路负责，本任务不动）
└── docs/
```

## 一键启动（两条命令）

```bash
cd server && npm start          # 端口 8787；PUBLIC_URL 环境变量可改写 agent card 里的 url
npx serve web -l 3000           # 前端 http://localhost:3000（或直接用浏览器打开 web/index.html）
```

公开 URL 用 pinggy 免费隧道（免注册；localtunnel 被本虚机出口代理挡住，见实测记录）：

```bash
# 端点隧道（先跑这条，从输出里取 https://xxx.free.pinggy.net）
ssh -p 443 -o "ProxyCommand=python3 /tmp/p018-proxy-connect.py %h %p" \
  -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o BatchMode=yes \
  -R0:localhost:8787 a.pinggy.io
# 再以该 URL 启动端点，让 /.well-known/agent.json 里的 url 写公开地址
PUBLIC_URL=https://xxx.free.pinggy.net npm start
# 前端同理另起一条隧道（端口 3000）
```

完整重起命令与隧道选型实录见 `docs/test-evidence.md`。

## 接口说明

| 接口 | 说明 |
|---|---|
| `GET /.well-known/agent.json` | agent card：name / url / provider / version / capabilities / skills |
| `GET /health` | `{"ok":true,"time":"<ISO UTC>"}` |
| `GET /mcp/tools` | 工具列表（time、crypto-price） |
| `POST /mcp` | JSON-RPC 2.0：`initialize` / `tools/list` / `tools/call`；也接受简写 `{"tool":"time"}` |
| `POST /fleet/spawn` | 舰队 spawn 子名接口；当前无签名器，返回 501 + 明确原因，不伪造成功（见下） |

工具（全部实时取数，绝不写死）：

- **time**：调用时服务器现取的 UTC 时间。
- **crypto-price**：调用时现取公开免费免 key 价格接口（Coinbase 优先，CoinGecko 备用；CoinGecko 从 Workers 边缘出口报 403，已实测）
  `https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd`
  返回当时价格 + 时间戳；上游失败返回明确错误（502 `UPSTREAM_ERROR`），不伪造数据。

## 前端发现页

输入任意 ENS 名 → 经 Sepolia ENSv2 Universal Resolver 实时解析（viem `getEnsAddress` /
`getEnsText`，公共免 key RPC 多路回退）→ 展示地址、`agent-context` 记录（解析 JSON
展示）、`agent-endpoint` 记录、ERC-8004 `agent-registration` 注册信息（含 Sepolia
Etherscan / ENS App 验证链接）、偏好收款资产与链（`payment-asset` / `payment-chain`）→
从记录里抽出 MCP 端点 URL（抽不到则用输入框里的值，默认 `http://localhost:8787`）→
实际 fetch 该端点：先 `/health`，再拉 `/.well-known/agent.json` 展示能力公布（A2A + MCP），
再调 `time` 与 `crypto-price`，实时结果展示在页面上。解析失败或端点调不通时如实显示错误。
第 4 区为舰队 spawn 表单，调 `POST /fleet/spawn` 发子名；发子名是链上写操作，须父名持有者
签名，本端点不存私钥，未接签名器时返回 501 并原样展示，链上那路接好签名器后即刻可用。

依赖：viem 走 CDN（esm.sh），无本地构建。需要联网（CDN + Sepolia 公共 RPC）。

## AI 生成代码声明（本届规则要求）

本仓库的全部代码均由 AI 代理（Muse 及其子代理）在 2026-12-05 建造黑客松作品期间生成，含 server/ 端点、web/ 前端、scripts/ 链上脚本；人类未直接手写代码。链上交易、实测记录与交易链接均为真实执行结果，非生成内容。

## 实测记录

见 `docs/test-evidence.md`（本地 curl 输出、vitalik.eth live 解析日志、localtunnel 公开 URL 与公网 curl 结果）。

## Live on Sepolia（链上实况，全部真实交易）

- **父名：`dreamscape-agents.eth`**（1 年，2027-12-04 到期）
- **Resolver：** PermissionedResolver `0x9367Ee6BB97a738cB95b7cB2b00a5FEB61e5CB7B`
- **Subregistry：** `0x56f21A01ef5EAAe4cA11fb7398b0b791F33FEF50`
- **钱包：** `0xA7Ae9CDB69Ea650F1fc28FC9cECbA7B9f1a7616E`（Sepolia 测试网，0.05 ETH 水龙头资金）

| Agent | ERC-8004 agentId | 注册交易 |
|---|---|---|
| researcher.dreamscape-agents.eth | 11636 | https://sepolia.etherscan.io/tx/0x52dd7421c1467a2f9819bedbac64321690d61071f226871be426302e5251edef |
| trader.dreamscape-agents.eth | 11638 | https://sepolia.etherscan.io/tx/0x66789a42e75db2f362a6eccc0c80cc581aa63b99dd4ae4b0a2b4ec68da97c9e1 |
| curator.dreamscape-agents.eth | 11639 | https://sepolia.etherscan.io/tx/0x0e524c7c14b7d2d79aa8c7ceffc1f4febad8d14602cefbb9d2b144b704f95d2a |

每名链上记录：`agent-context`（JSON）、`agent-endpoint` / `agent-endpoint[mcp]`（MCP 端点）、
`agent-registration[<ERC-7930>][<agentId>]` = `1`（ENSIP-25）、`payment-preference`（ERC-7930 拼接，
ENSIP-31 草案格式）、`payment-asset` = MockUSDC、`payment-chain` = sepolia、
`account[0x0001000003aa36a700][0]`（ENSIP-24）。父名注册：
https://sepolia.etherscan.io/tx/0xc4c35badd7711ea55007fc60208124e7c10c274d10abb2e6c7c179c67dd271d9

委托实测：`grantSetterRoles` 把改 `agent-context` 的权委托给
`0x01B65D246DB59bb8bEA46633A7a9F8E4b9753D46`，
https://sepolia.etherscan.io/tx/0x9ad84d1175fdfd6f49a8caec6a38949727e61283a1e6186882c3aac4ccad0b10
（模拟验证：委托方能改 `agent-context`、改 `description` 被拒；父名持有者两键都能改）。

Spawn 实测：`scripts/spawn-agent.mjs scout1` 已签发 `scout1.dreamscape-agents.eth` 并写好记录，
https://sepolia.etherscan.io/tx/0x1c610fd04c21f6bd3404e1f43bab2b427915d7a4e4b0581af076344ef70ff785

全部 43 笔交易与最终验证见 `STATUS.md` §4。`agent-endpoint` 与 `agent-context` 里的
`endpoints.mcp` 均已更新为稳定的 Worker 地址
`https://p-018-ens-agent-directory.dxiao0438.workers.dev`（2026-12-05 05:27 CST，
阶段 F，4 笔交易，实读验证通过）。

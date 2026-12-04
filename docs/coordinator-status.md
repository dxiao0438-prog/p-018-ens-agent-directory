# P-018 建造总负责状态（2026-12-05 约 04:32 CST）

## 两路均已完成

### 链上路（已完成，卡在 ETH）
- 测试钱包 `0xA7Ae9CDB69Ea650F1fc28FC9cECbA7B9f1a7616E`，余额 0 Sepolia ETH。
- 父名 `dreamscape-agents.eth` 已实查可注册（$8.000021/年 MockUSDC，可自铸）。
- ERC-8004、ENSIP-25/26/28/31 格式已核实；官方地址与 ABI 在 `scripts/abis/`。
- 堵点：8 路水龙头全被卡。待父级定夺：A 老板转约 0.05 Sepolia ETH 到测试地址；B 浏览器走 Google Cloud / Alchemy 水龙头。
- 详见 [STATUS.md](sandbox://workspace/p-018-ens-agent-directory/STATUS.md)。

### 端点 + 前端路（已完成， coordinator 已实测公开 URL 通）
- 端点：https://asbue-87-81-233-73.free.pinggy.net（`/health`、`/.well-known/agent.json`、MCP time / crypto-price 实时取数，均通）
- 前端：https://pwpgb-87-81-229-24.free.pinggy.net（HTTP 200）
- 加分项已做进前端：舰队 spawn 表单、ERC-8004 展示、MCP/A2A 能力公布、偏好收款资产与链。
- 详见 [docs/test-evidence.md](sandbox://workspace/p-018-ens-agent-directory/docs/test-evidence.md)。

## 待办（按顺序）
1. **ETH 到账**（等父级定夺 A/B）→ 链上路执行：注册父名 → 签发 3 子名并写记录 → ERC-8004 注册 → grantSetterRoles 实测 → spawn-agent 脚本 → agent-endpoint[mcp] 补写当前隧道 URL。
2. **隧道续命**：两条 pinggy 隧道约 2026-12-05 05:28–05:30 CST 过期，URL 会变。写记录前须重起隧道并用新 URL；提交前再重起一次并立即录演示视频。长期稳定托管（如 Dreamscape/Cloudflare 部署）需父级另行安排，本路不擅自碰老板账号。
3. **舰队 spawn 接签名器**：目前 `POST /fleet/spawn` 返回 501 SIGNER_NOT_CONFIGURED（诚实），ETH 到账后链上路接好即刻可用，前端不用改。
4. **前端浏览器截图**：本线无浏览器能力，须浏览器侧代理在公开前端页上点一次 vitalik.eth 补截图。
5. **演示视频 2–4 分钟**：脚本由端点路准备，录制由父级做；须在隧道活着时录。
6. **提交**：README 已补 AI 生成代码声明；公开 GitHub 仓的 push 与提交由父级安排，本线不自行 push。

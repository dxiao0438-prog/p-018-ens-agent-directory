# P-018 ENS Agent Directory — 链上状态（已完成）

更新：2026-12-05 05:30 CST。阶段 F 完成：4 个名字的 agent-endpoint / agent-endpoint[mcp] 与 agent-context 里的 endpoints.mcp 已全部更新为稳定的 Cloudflare Worker URL 并经 Universal Resolver 实读验证。pinggy 临时隧道作废。
本届 = Agentic Markets；ENS 赛道唯一：Best Integration of AI Agents with ENSv2 — $5,000
（1st $2,000 / 2nd $1,500 / 3rd $1,000 / 4th $500）。0G 不是本届赞助商，未碰。

## 1. 测试钱包与资金
- 地址：`0xA7Ae9CDB69Ea650F1fc28FC9cECbA7B9f1a7616E`（私钥只在本地 `.env`，600 权限，gitignored）
- 资金：Google Cloud 水龙头免费领 0.05 Sepolia ETH（无真钱、无绑卡）
  - https://sepolia.etherscan.io/tx/0x1f82bd3137b907b28c8adfdb1c5500491fe9ba0c0e6165960f98a1ad78dae4ce（区块 12271694）
- 全部链上操作后余额：0.049986 Sepolia ETH（Sepolia gas 价极低，43 笔交易共约 0.000014 ETH；阶段 F 的 4 笔 gas 低于余额显示精度，余额未变）

## 2. 已注册名字（Sepolia ENSv2）
- 父名：`dreamscape-agents.eth`，到期 2027-12-04（expiry 1827953136），tokenId 53504118750496719595135922188163914527693473298664490336196162532876421693440
- Resolver：per-account PermissionedResolver 代理 `0x9367Ee6BB97a738cB95b7cB2b00a5FEB61e5CB7B`（VerifiableFactory 部署，salt keccak256("OwnedResolver", owner, 0)）
- Subregistry（UserRegistry 代理）：`0x56f21A01ef5EAAe4cA11fb7398b0b791F33FEF50`（salt keccak256("UserRegistry", namehash, 0)）
- 子名：`researcher` / `trader` / `curator`（各有 agent 记录）+ `scout1`（spawn 脚本实测签发）

| Agent | ENS 名 | ERC-8004 agentId |
|---|---|---|
| researcher | researcher.dreamscape-agents.eth | 11636 |
| trader | trader.dreamscape-agents.eth | 11638 |
| curator | curator.dreamscape-agents.eth | 11639 |
| scout1（spawn 实测） | scout1.dreamscape-agents.eth | —（未注册 ERC-8004，仅演示 spawn） |

## 3. 每名记录（均经 Universal Resolver 实读验证通过）
- 地址：测试钱包地址（setAddress，coin type 60）
- `agent-context`：JSON（name / capabilities / chains ["sepolia"] / description / endpoints.mcp）
- `agent-endpoint[mcp]` 与 `agent-endpoint`：`https://p-018-ens-agent-directory.dxiao0438.workers.dev`（Cloudflare Worker 稳定地址，阶段 F 已更新，见 §4；pinggy 临时 URL 已作废）
- `agent-registration[<ERC-7930>][<agentId>]` = `1`（ENSIP-25）+ `agent-registration` JSON 展示键（registry / registryAddress / agentId / explorer）
- `payment-preference`：MockUSDC 与原生 Sepolia ETH 的 ERC-7930 地址逗号拼接（ENSIP-31 草案，本目录约定格式）
- `payment-asset` = `MockUSDC`，`payment-chain` = `sepolia`
- `account[0x0001000003aa36a700][0]`：测试钱包地址 20 字节（ENSIP-24 data 记录，setData 写入）
- 父名另有 fleet agent-context（含 3 个子名列表）

## 4. 交易全表（43 笔，全部 Success）
### 阶段 A — 父名注册
| 步骤 | 交易 |
|---|---|
| MockUSDC mint 100（第一次） | https://sepolia.etherscan.io/tx/0x28539dbbac59d258a4a228c7c186e5212ee394a39011f5a943639d955b2f1cef |
| approve registrar 10 USDC（第一次） | https://sepolia.etherscan.io/tx/0x2740fc4758e93a069ab1bf919e2acdcb007855683906619e921e7b3220b6cfca |
| MockUSDC mint 100（重跑） | https://sepolia.etherscan.io/tx/0x62acceba76da19b849e09082a4429d75018ec0f37c5421d13b40f527ce937c53 |
| approve registrar 10 USDC（重跑） | https://sepolia.etherscan.io/tx/0x2877c29edd713807d1aaf6c84e59fdde13316016421bd22c5f70355010efafc2 |
| commit | https://sepolia.etherscan.io/tx/0x2fa74ad3346865c636d1631f7ae7b623b1d945468facfa879a5de6e8d473c739 |
| register dreamscape-agents.eth（1 年，$8.000021 MockUSDC） | https://sepolia.etherscan.io/tx/0xc4c35badd7711ea55007fc60208124e7c10c274d10abb2e6c7c179c67dd271d9 |

### 阶段 B — 子名签发（subregistry）
| 步骤 | 交易 |
|---|---|
| deployProxy UserRegistry | https://sepolia.etherscan.io/tx/0x5152871335aea2fbd2c9df17c1f8de46694b206ac8decbf7dbae3a5bc8a6335d |
| setSubregistry | https://sepolia.etherscan.io/tx/0x9e78e222922076dde0a9459e98605d994ebd57f056e4d8151a4d3972def9951d |
| setParent（规范父指针） | https://sepolia.etherscan.io/tx/0x1adc551cde975c7fdadb16208e2b1779614bae1703e231956452827395bb0bdf |
| register researcher | https://sepolia.etherscan.io/tx/0x37eb6a45e5522a1f0666ac514657d09ecaf3f5e5627507413cf54808869ef51e |
| register trader | https://sepolia.etherscan.io/tx/0x8e5c6cd773f6d2498ddd3794590b3ec4d9b9758abe54609b5dcf504442bd6bf6 |
| register curator | https://sepolia.etherscan.io/tx/0x351e70985f767e1bdca4379b6c05800a44ab9200cbba9d60f139a8eb2ffe69f2 |

### 阶段 B2 — PermissionedResolver 与记录
| 步骤 | 交易 |
|---|---|
| setResolver ×4（误指 PublicResolverV2 的一轮，no-op，已作废） | 0xbdec09c366961cedf431adeb9d7f85e451fbe0e8d6dcd85b9f222197e3c54932 / 0x2698908e67ee8daf07c3a47ae42aec38f9ff6ced6f7bed825d4372d460a4e803 / 0xd1ab9caec141b97d4ca008621f673475c66ee3e54032fa42607efbdeb5fe6dab / 0x782bc94fcface8ea38135a74935e791eba0c76f60d0a3ae2795a6c5a9f9ab86f |
| deployProxy PermissionedResolver | https://sepolia.etherscan.io/tx/0xe32b1ba3558f9d6afa00e2fd40d01a78386f29611b59c58c258cbf2bd298309a |
| setResolver 父名 → PermissionedResolver | https://sepolia.etherscan.io/tx/0x741bb2afd1ea1e2f4d21cd500625319b56e2bc4bb07087de451578f462d652d4 |
| setResolver researcher | https://sepolia.etherscan.io/tx/0xa53c8d87bd4cb852ec5178cc44e612f4a0d49e1f23b719b4d2034602415c122a |
| setResolver trader | https://sepolia.etherscan.io/tx/0x9fa675a4d16f0d036caafa3976f0f5864d4bcd54e85b74e2660f6b8c1401835b |
| setResolver curator | https://sepolia.etherscan.io/tx/0x4986453932719c66925b4d3fb481ec864e7dcf4b89bced770e6c80e8a2a53f75 |
| 父名记录 multicall | https://sepolia.etherscan.io/tx/0x5563f3a9c7df2b02ca1eed2e4b8e2c2a1a34a391efe15c663f59ff3f50287d62 |
| researcher 记录 multicall | https://sepolia.etherscan.io/tx/0x044eb76d345ba3e5bf2ecd23054cce8d0d8fbcfc8f4b4c5e79fcbd51138116f4 |
| trader 记录 multicall | https://sepolia.etherscan.io/tx/0x6e0ae6e034a5324beb21993ab486756688bfd28a6688bea54bca17afeb5f1f72 |
| curator 记录 multicall | https://sepolia.etherscan.io/tx/0x165679432f85e2c6b973fd86ebd833715fa900ec334f54f781fbcef9b33fe12e |

### 阶段 C — ERC-8004 注册
| 步骤 | 交易 |
|---|---|
| ERC-8004 register researcher（agentId 11636） | https://sepolia.etherscan.io/tx/0x52dd7421c1467a2f9819bedbac64321690d61071f226871be426302e5251edef |
| researcher agent-registration 记录 | https://sepolia.etherscan.io/tx/0x6c86472f884b56189a294c6ab6717844a2a0b4a123935540d7e70377eab2fa80 |
| ERC-8004 register trader（agentId 11638） | https://sepolia.etherscan.io/tx/0x66789a42e75db2f362a6eccc0c80cc581aa63b99dd4ae4b0a2b4ec68da97c9e1 |
| trader agent-registration 记录 | https://sepolia.etherscan.io/tx/0x7ba690e5b2c658f7ca31dec684df1dffa7e3b087b8cd1ad89d8cb723abc932c7 |
| ERC-8004 register curator（agentId 11639） | https://sepolia.etherscan.io/tx/0x0e524c7c14b7d2d79aa8c7ceffc1f4febad8d14602cefbb9d2b144b704f95d2a |
| curator agent-registration 记录 | https://sepolia.etherscan.io/tx/0x89e5d3189cdeb8f74a895dab4a7f7f06725436cbc03dd4dff63f9e83198d0570 |

### 阶段 D — 委托 + spawn 实测
| 步骤 | 交易 |
|---|---|
| grantSetterRoles（agent-context 键 → 委托地址 0x01B65D246DB59bb8bEA46633A7a9F8E4b9753D46） | https://sepolia.etherscan.io/tx/0x9ad84d1175fdfd6f49a8caec6a38949727e61283a1e6186882c3aac4ccad0b10 |
| spawn scout1 注册 | https://sepolia.etherscan.io/tx/0x1c610fd04c21f6bd3404e1f43bab2b427915d7a4e4b0581af076344ef70ff785 |
| spawn scout1 记录 | https://sepolia.etherscan.io/tx/0x4a3a83e79b35601233e574e985ac90bde99552cceba5d47a9838dee012a87ca0 |

### 阶段 E — agent-endpoint 更新为新隧道 URL（2026-12-05 05:04 CST）
虚机重启后旧 pinggy 隧道死亡，父级重起服务得新端点 URL；本阶段用父名持有者 setRecords 各发 1 笔 multicall，把 4 个名字的 `agent-endpoint` 与 `agent-endpoint[mcp]` 两键更新为新 URL，脚本 `scripts/stage-e-update-endpoint.mjs`。旧 URL `https://asbue-87-81-233-73.free.pinggy.net` 已过期失效。
| 名字 | 交易 |
|---|---|
| researcher.dreamscape-agents.eth | https://sepolia.etherscan.io/tx/0xf6836d31b0085296dd5ed4e82d880c3b1e5ea3bc816dcea813ec8ae1c9de88cf |
| trader.dreamscape-agents.eth | https://sepolia.etherscan.io/tx/0x8152a8114ee9aeb1106f10c7a4b4d6d2fb66527b0bb3ab0943e9dc6f38230d4a |
| curator.dreamscape-agents.eth | https://sepolia.etherscan.io/tx/0x379e325b521fe331be899169be1757e79271a572b21a235cfc79c03c5a42da09 |
| scout1.dreamscape-agents.eth | https://sepolia.etherscan.io/tx/0x82cf32fdb55b1934d60b52196a4d972a6ede8cee6c7313abcc8d381ac14447ac |
更新后经 `scripts/verify-live.mjs` 对 4 个名字逐一实读验证：两键均为新 URL。余额 0.049986 Sepolia ETH。

### 阶段 F — endpoint + agent-context 更新为 Worker 稳定 URL（2026-12-05 05:27 CST）
Cloudflare Worker 已部署并验证通过（https://p-018-ens-agent-directory.dxiao0438.workers.dev）；pinggy 隧道约 06:01 过期。本阶段用父名持有者 setRecords 各发 1 笔 multicall（3 个 setText：`agent-endpoint`、`agent-endpoint[mcp]`、`agent-context`），把 4 个名字全部更新为 Worker URL；`agent-context` 是先实读现有 JSON、只把 `endpoints.mcp` 换成 Worker URL、其他字段原样保留。脚本 `scripts/stage-f-update-endpoint-worker.mjs`；`scripts/lib.mjs` 的 `ENDPOINT_URL` 常量已同步改为 Worker URL。父名 fleet `agent-context` 经实读确认不含端点 URL，无需更新。
| 名字 | 交易 |
|---|---|
| researcher.dreamscape-agents.eth | https://sepolia.etherscan.io/tx/0x32cf113897647b52735f28977d87df5a156b8113c2e7244929497474a86ab16d |
| trader.dreamscape-agents.eth | https://sepolia.etherscan.io/tx/0xd88d236f902afb4f946bcddf634edb3894928ae173cbfc315958fd040ccc0aad |
| curator.dreamscape-agents.eth | https://sepolia.etherscan.io/tx/0x10771126b0e0c79c01c0a1a59851b13a1416db3e8c5a5e734afba65cc345efd0 |
| scout1.dreamscape-agents.eth | https://sepolia.etherscan.io/tx/0x758f97b625320d45dcdd78f75aee6b96158d6b56fb87eb42bd713f843fe40c10 |
更新后经 `scripts/verify-live.mjs` + 全量实读对 4 个名字逐一验证：`agent-endpoint`、`agent-endpoint[mcp]` 与 `agent-context` 里的 `endpoints.mcp` 均为 Worker URL。余额 0.049986 Sepolia ETH。

## 5. 委托实测（grantSetterRoles，行为验证通过）
- 授权交易见上表；委托地址为全新生成、无资金地址（私钥未保存、未使用）。
- 模拟调用验证：委托地址能改 `agent-context`（通过），改 `description` 被 revert（0x4b27a133，应为 EACUnauthorizedAccountRoles）；父名持有者两键都能改。
- 映射说明：PermissionedResolver 的委托原语就是 `grantSetterRoles(setter calldata, account)`；PublicResolverV2 上对应的原语是 `approve(node, delegate, true)`。本项目用前者。

## 6. 已知问题与待办（提交前）
1. **已闭环（2026-12-05 05:27）：endpoint 已是 Worker 稳定 URL。**Cloudflare Worker 已部署并验证通过，阶段 F 已把 4 个名字（3 子名 + scout1）的 `agent-endpoint`、`agent-endpoint[mcp]` 与 `agent-context` 里的 `endpoints.mcp` 全部更新为 `https://p-018-ens-agent-directory.dxiao0438.workers.dev` 并实读验证；`lib.mjs` 的 `ENDPOINT_URL` 常量已同步。pinggy 临时 URL（yellr 端点 / jcepr 前端，约 06:01 过期；更早的 asbue 已死）不再使用。Worker 部署件在 `worker/`，部署状态见 `docs/cloudflare-worker.md`（父级维护，不要重复部署或改它）。
2. **PublicResolverV2 走不通（已实测）**：`canModifyName` 对名字持有者返回 false，setText/setAddr 与 multicall 均 revert。ENSv2 的正确写法是 per-account PermissionedResolver（本项目已改用并验证通过）。不要再把名字指回 PublicResolverV2。
3. `payment-preference` 的编码是本目录约定（逗号拼接 ERC-7930），ENSIP-31 仍为草案，未最终定稿——README/提交说明中如实写明。
4. 首次跑 `stage-a-register.mjs` 时 commit 的 referrer 曾误用 20 字节零地址（应为 bytes32 零值），已修；commit 本身成功，register 用同一 secret 完成，无遗留问题。
5. 水龙头：多路被卡后，只有 Google Cloud Web3 水龙头经老板桌面 Chrome 浏览器领到币（0.05 ETH，交易见 §1）；Alchemy 备选未用上。

## 7. 文件
- `scripts/lib.mjs`（共享库，`ENDPOINT_URL` 已是 Worker 地址）、`stage-a-register.mjs`、`stage-a2-register.mjs`、`stage-b-subnames.mjs`、`stage-b2-resolver.mjs`、`stage-c-erc8004.mjs`、`stage-d-delegate.mjs`、`stage-e-update-endpoint.mjs`、`stage-f-update-endpoint-worker.mjs`、`spawn-agent.mjs`（`node spawn-agent.mjs <subname> [description]`）、`probe-resolver.mjs`、`probe-delegate.mjs`、`check-readonly.mjs`、`verify-live.mjs`、`proxy-connect.py`（隧道代理，仓库持久化）、`gen-wallet.mjs`
- `scripts/abis/*.json`（官方 ABI）
- `.env`（私钥，600 权限，gitignored）
- 运行状态（secret、tx hashes）只在 `/tmp/p018-state.json`，不进仓库

# 演示视频分镜脚本（2–4 分钟，目标约 3:00）

> 录制前提（录前逐项确认，缺一项不录）：
> - pinggy 隧道活着：端点 https://yellr-2a04-4e41-34-21a0--a8a7-a1a0.free.pinggy.net、前端 https://jcepr-2a04-4e41-20-966--12fd-8966.free.pinggy.net，约北京时间 2026-12-05 06:01 过期。过期后按 `docs/test-evidence.md` 第 4 节重起隧道并更新链接再录。
> - 浏览器能联网：前端依赖 esm.sh CDN（viem）与 Sepolia 公共 RPC，断网录出来是空白页。
> - 端点框默认是 `http://localhost:8787`，录制前务必把公开端点 URL 粘贴进端点输入框，否则 MCP 调用走本地、录出来是错的。
> - 旁白用中文普通话口播；画面是英文界面处，配英文字幕说明关键操作（下方每段已写）。
> - 只演示已验证的功能，不编造、不摆拍成功。`/fleet/spawn` 未接签名器时返回 501 是诚实行为，录的时候如实说，不要演成“已上链”。

## 0:00–0:15 开场：这是什么

- **画面：** 前端首页全屏（`https://jcepr-2a04-4e41-20-966--12fd-8966.free.pinggy.net`），鼠标停在标题区，名字输入框里默认的 `vitalik.eth` 可见。
- **旁白：** “这是 ENS Agent Directory，一个跑在 ENSv2 上的 AI agent 目录。每个 agent 都有自己的子名，名字里直接写着它会什么、怎么联系、用什么收款。”
- **字幕：** ENS Agent Directory — an agent directory on ENSv2 (Sepolia).
- **时长：** 15 秒。

## 0:15–1:00 演示①：查 vitalik.eth，证明不是写死数据

- **画面：** 点“查询”（名字框已默认填 `vitalik.eth`）。页面经 Sepolia Universal Resolver 实时解析，约 0.4 秒出结果：地址 `0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045`；`agent-context` 与 `agent-endpoint` 两栏显示为空（null）。
- **旁白：** “先查一个和我们没关系的普通名字，vitalik.eth。地址是现场解析出来的，0.4 秒；它没有 agent 记录，页面就老实显示没有——不是所有名字都预填了答案。”
- **字幕：** Live resolution via Sepolia Universal Resolver — no hardcoded data. No agent records on this name.
- **时长：** 45 秒。
- **核对点：** 地址必须与上方一致；若解析失败或超时，停下重录，不要用旧截图顶。

## 1:00–2:00 演示②：查 researcher，现场调 MCP 工具

- **画面（1:00–1:25）：** 名字框改成 `researcher.dreamscape-agents.eth`，点查询。页面显示：地址 `0xA7Ae9CDB69Ea650F1fc28FC9cECbA7B9f1a7616E`；`agent-context` JSON（capabilities 含 research / time / crypto-price / market-brief）；`agent-endpoint` 与 `agent-endpoint[mcp]` 为当前端点 URL；`agent-registration` 显示 registry erc8004、agentId 11636；`payment-asset` MockUSDC、`payment-chain` sepolia。
- **画面（1:25–2:00）：** 端点框粘贴公开端点 URL，先点 `/health`（返回 `{"ok":true,"time":"<当前 UTC>"}`），再拉 `/.well-known/agent.json`（展示 capabilities：mcp、a2a、time、crypto-price），然后调 `time`（返回调用那一刻的 UTC 时间），再调 `crypto-price`（返回 CoinGecko 当时 ETH 美元价 + 时间戳）。
- **旁白：** “再查我们舰队里的 researcher。名字里写着它的能力、端点、收款方式，还有 ERC-8004 的注册号 11636。然后直接调它的 MCP 工具：时间是调用那一刻现取的，价格是 CoinGecko 当时现取的——调两次，数字会变，证明没有写死。”
- **字幕：** Records read live from the name. MCP tools called live: time + CoinGecko ETH price, fetched at call time.
- **时长：** 60 秒。
- **核对点：** crypto-price 调两次、价格或时间戳有变化才说明现取现算；若 CoinGecko 上游失败、页面返回 502 报错，如实录下报错并口播“上游失败时不伪造数据”，不要剪掉重录成假成功。

## 2:00–2:40 演示③：打开 Etherscan，证明链上真实存在

- **画面：** 新标签页打开 Sepolia Etherscan，依次展示两笔交易：researcher 的 ERC-8004 注册（agentId 11636，https://sepolia.etherscan.io/tx/0x52dd7421c1467a2f9819bedbac64321690d61071f226871be426302e5251edef）与 `grantSetterRoles` 委托交易（https://sepolia.etherscan.io/tx/0x9ad84d1175fdfd6f49a8caec6a38949727e61283a1e6186882c3aac4ccad0b10）。每笔停留几秒，Status 栏的 Success 可见。
- **旁白：** “这些不是前端自己写的数据，都是 Sepolia 上的真实交易。ERC-8004 注册把 researcher 写进了链上 agent 注册表；这笔委托把改 agent-context 的权交给了另一个地址，改别的键会被拒绝——权限是真上链的。”
- **字幕：** Real Sepolia transactions — ERC-8004 registration + Enhanced Access Control delegation.
- **时长：** 40 秒。

## 2:40–3:00 结尾：spawn 新 agent 与 ERC-8004

- **画面（2:40–2:50）：** 回到前端第 4 区舰队 spawn 表单，subname 框默认 `scout1`，点提交，页面原样展示 `501` 返回（未接签名器，不伪造成功）。
- **画面（2:50–3:00）：** 切到 Etherscan 的 scout1 注册交易（https://sepolia.etherscan.io/tx/0x1c610fd04c21f6bd3404e1f43bab2b427915d7a4e4b0581af076344ef70ff785），旁白收尾时画面叠三行字：researcher 11636 / trader 11638 / curator 11639。
- **旁白：** “舰队还能 spawn 新 agent——scout1 已经用脚本在链上签发了，只是端点还没接签名器，所以表单现在诚实地返回 501，不假装成功。三个 agent 都已在 ERC-8004 注册：11636、11638、11639。”
- **字幕：** Fleet spawn verified on-chain (scout1). ERC-8004: researcher 11636 · trader 11638 · curator 11639.
- **时长：** 20 秒。

## 总时长

约 3 分 00 秒（15 + 45 + 60 + 40 + 20），在 2–4 分钟要求内。

## 录制后自检（交付前逐项打勾）

1. 全片无任何一句台词/旁白声称了未验证的功能（spawn 表单 501 必须原样保留，不得剪掉或配音改成“成功”）。
2. vitalik.eth 地址、researcher 记录、两笔 Etherscan 交易的 Success 状态在画面上可读。
3. crypto-price 至少出现一次真实价格 + 时间戳；若录到 502，如实保留并口播说明。
4. 视频里出现的端点/前端 URL 与录制时真实有效的隧道地址一致（过期 URL 不许出现在成片里）。
5. 画面无私钥、无 `.env` 内容、无钱包助记词（全片任何一帧都不许出现）。

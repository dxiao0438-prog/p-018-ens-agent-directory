/**
 * P-018 ENS Agent Directory — Cloudflare Worker build.
 *
 * Single Worker serving BOTH the discovery frontend and the MCP/HTTP endpoint,
 * so the live demo is one stable *.workers.dev URL (no expiring tunnel).
 * Ported 1:1 from server/index.js (zero-dep Node http service) + web/index.html.
 *
 * Generated file: worker.js (built by build-worker.py, which embeds the
 * frontend HTML as a JSON string). Do not hand-edit worker.js; edit this
 * template and rebuild.
 *
 * Routes:
 *   GET  /                          Discovery frontend (HTML, endpoint input
 *                                   defaults to this Worker's own origin)
 *   GET  /index.html                Same as /
 *   GET  /.well-known/agent.json    Agent card; `url` is derived from the
 *                                   request origin, so it always matches.
 *   GET  /health                    {"ok":true,"time":"<ISO UTC now>"}
 *   GET  /mcp/tools                Tool list
 *   POST /mcp                      JSON-RPC 2.0 (initialize / tools/list /
 *                                   tools/call) + {"tool","args"} shorthand
 *   POST /fleet/spawn              501 SIGNER_NOT_CONFIGURED (honest: no
 *                                   signer, no private key ever stored here)
 *
 * Tools (live data only): time (server UTC at call time), crypto-price
 * (live ETH/USD from public key-free price APIs — Coinbase first
 * (CoinGecko blocks Cloudflare Workers edge IPs with 403, verified
 * 2026-12-05), CoinGecko as fallback; explicit 502 on upstream failure,
 * never fabricated).
 */

// "<!doctype html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>P-018 ENS Agent Directory — 发现页</title>\n<style>\n  body { font-family: system-ui, -apple-system, \"Segoe UI\", sans-serif; max-width: 760px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; color: #1a1a1a; }\n  h1 { font-size: 1.4rem; }\n  input[type=text] { width: 100%; padding: .6rem; font-size: 1rem; box-sizing: border-box; }\n  button { padding: .6rem 1.2rem; font-size: 1rem; margin-top: .5rem; cursor: pointer; }\n  .row { display: flex; gap: .5rem; align-items: center; margin-top: .5rem; flex-wrap: wrap; }\n  .row label { font-size: .9rem; color: #555; }\n  .row input { flex: 1; min-width: 200px; padding: .45rem; font-size: .95rem; }\n  pre { background: #f4f4f4; padding: .8rem; overflow-x: auto; white-space: pre-wrap; word-break: break-word; border-radius: 6px; }\n  .ok { color: #0a7d2c; } .err { color: #b00020; } .muted { color: #666; font-size: .9rem; }\n  section { margin-top: 1.5rem; }\n  .example { margin-right: .4rem; }\n</style>\n</head>\n<body>\n<h1>P-018 ENS Agent Directory — 发现页</h1>\n<p class=\"muted\">\n  输入任意 ENS 名，页面经 <b>Sepolia ENSv2 Universal Resolver</b> 实时链上解析（viem，CDN 加载），\n  再实际请求该名字 agent-endpoint 记录里的 MCP 端点。展示：地址、agent-context、\n  agent-endpoint、ERC-8004 agent-registration 注册信息、偏好收款资产与链（payment-asset /\n  payment-chain）、以及端点 live agent.json 能力公布。所有数据均为实时查询结果，不写死。\n</p>\n\n<section>\n  <label for=\"name\">ENS 名字</label>\n  <input id=\"name\" type=\"text\" value=\"vitalik.eth\" placeholder=\"例如 vitalik.eth\" spellcheck=\"false\">\n  <div>\n    <button id=\"go\">查询</button>\n    <span class=\"muted\">示例：</span>\n    <button class=\"example\" data-name=\"vitalik.eth\">vitalik.eth</button>\n    <button class=\"example\" data-name=\"ens.eth\">ens.eth</button>\n    <button class=\"example\" data-name=\"nick.eth\">nick.eth</button>\n  </div>\n  <div class=\"row\">\n    <label for=\"endpoint\">MCP 端点（默认本地，解析到 agent-endpoint 记录后自动替换）</label>\n    <input id=\"endpoint\" type=\"text\" value=\"http://localhost:8787\" spellcheck=\"false\">\n  </div>\n  <p class=\"muted\">启动方式：<code>npx serve web -l 3000</code> 后打开 http://localhost:3000，或直接用浏览器打开本文件。需要联网（CDN 加载 viem + Sepolia 公共 RPC）。</p>\n</section>\n\n<section>\n  <h2>1. 链上解析（Sepolia ENSv2）</h2>\n  <pre id=\"ens\">尚未查询。</pre>\n</section>\n\n<section>\n  <h2>2. 能力公布（agent.json / A2A + MCP）</h2>\n  <pre id=\"caps\">尚未查询。</pre>\n</section>\n\n<section>\n  <h2>3. 端点实时调用</h2>\n  <pre id=\"mcp\">尚未查询。</pre>\n</section>\n\n<section>\n  <h2>4. 舰队：spawn 新子名 agent（演示）</h2>\n  <p class=\"muted\">\n    发子名是链上写操作，须父名持有者签名。本端点不存私钥、不会伪造成功；\n    未接签名器时后端如实返回 501，页面原样展示。签名器由链上那路接通后，此表单即刻可用。\n  </p>\n  <div class=\"row\">\n    <label for=\"subname\">子名</label>\n    <input id=\"subname\" type=\"text\" value=\"scout1\" spellcheck=\"false\">\n    <label for=\"parent\">父名</label>\n    <input id=\"parent\" type=\"text\" value=\"\" placeholder=\"父 ENS 名，如 myagent.eth\" spellcheck=\"false\">\n    <button id=\"spawn\">Spawn 子名 agent</button>\n  </div>\n  <pre id=\"fleet\">尚未操作。</pre>\n</section>\n\n<script type=\"module\">\nimport { createPublicClient, http, fallback } from \"https://esm.sh/viem@2.38.3\";\nimport { sepolia } from \"https://esm.sh/viem@2.38.3/chains\";\n\n// 公共 Sepolia RPC（免 key），按顺序回退。\nconst RPCS = [\n  \"https://ethereum-sepolia-rpc.publicnode.com\",\n  \"https://rpc.sepolia.org\",\n  \"https://rpc2.sepolia.org\",\n  \"https://eth-sepolia.public.blastapi.io\",\n  \"https://sepolia.drpc.org\",\n];\nconst client = createPublicClient({\n  chain: sepolia,\n  transport: fallback(RPCS.map((u) => http(u, { timeout: 20_000 }))),\n});\n\nconst $ = (id) => document.getElementById(id);\nconst show = (el, obj) => { el.textContent = typeof obj === \"string\" ? obj : JSON.stringify(obj, null, 2); };\nconst tryJson = (s) => { try { return JSON.parse(s); } catch { return s; } };\n\nasync function resolveName(name) {\n  const out = { name, network: \"sepolia\", resolver: \"ENSv2 Universal Resolver (viem getEnsAddress/getEnsText)\", queried_at: new Date().toISOString() };\n  try {\n    out.address = await client.getEnsAddress({ name });\n  } catch (e) { out.address_error = String(e.message || e).slice(0, 300); }\n  // Text records, each read live from the chain. Missing record => null (not an error).\n  // agent-context / agent-endpoint: agent metadata + MCP endpoint.\n  // agent-registration: ERC-8004 registration info (registry id etc., written by the chain lane).\n  // payment-asset / payment-chain: preferred payment asset & chain.\n  const keys = [\"agent-context\", \"agent-endpoint\", \"agent-registration\", \"payment-asset\", \"payment-chain\"];\n  for (const key of keys) {\n    try {\n      const v = await client.getEnsText({ name, key });\n      out[key] = v === null ? null : tryJson(v);\n      out[`${key}_raw`] = v;\n    } catch (e) { out[`${key}_error`] = String(e.message || e).slice(0, 300); }\n  }\n  // Chain-verification hint for ERC-8004: point at the Sepolia explorer page\n  // for the resolved address so a reviewer can verify the record on-chain.\n  if (out.address) {\n    out.verify_onchain = `https://sepolia.etherscan.io/address/${out.address}`;\n    out.ens_app = `https://sepolia.app.ens.domains/${name}`;\n  }\n  return out;\n}\n\n// 从 agent-endpoint 记录里抽出 MCP 端点 URL：支持 JSON {\"mcp\": \"...\"}、\n// {\"agent-endpoint\": ...}、纯 URL 字符串等形式；抽不到就沿用输入框里的值。\nfunction extractEndpointUrl(parsed) {\n  if (!parsed) return null;\n  if (typeof parsed === \"string\" && /^https?:\\/\\//.test(parsed)) return parsed;\n  if (typeof parsed === \"object\") {\n    for (const k of [\"mcp\", \"url\", \"endpoint\", \"agent-endpoint\"]) {\n      const v = parsed[k];\n      if (typeof v === \"string\" && /^https?:\\/\\//.test(v)) return v;\n    }\n    if (parsed.mcp && typeof parsed.mcp === \"object\" && typeof parsed.mcp.url === \"string\") return parsed.mcp.url;\n  }\n  return null;\n}\n\nasync function callEndpoint(base) {\n  const out = { endpoint: base, queried_at: new Date().toISOString() };\n  const clean = base.replace(/\\/+$/, \"\");\n  try {\n    const r = await fetch(`${clean}/health`);\n    out.health_status = r.status;\n    out.health = await r.json();\n  } catch (e) { out.health_error = `调 /health 失败: ${String(e.message || e).slice(0, 300)}`; return out; }\n  // Capability announcement: fetch the live agent card (A2A discovery + MCP list).\n  try {\n    const r = await fetch(`${clean}/.well-known/agent.json`);\n    out.agent_card = await r.json();\n  } catch (e) { out.agent_card_error = `取 agent.json 失败: ${String(e.message || e).slice(0, 300)}`; }\n  for (const tool of [\"time\", \"crypto-price\"]) {\n    try {\n      const r = await fetch(`${clean}/mcp`, {\n        method: \"POST\",\n        headers: { \"content-type\": \"application/json\" },\n        body: JSON.stringify({ jsonrpc: \"2.0\", id: Date.now(), method: \"tools/call\", params: { name: tool, arguments: {} } }),\n      });\n      const j = await r.json();\n      out[tool] = j.result?.structuredContent ?? j.result ?? j.error ?? j;\n    } catch (e) { out[`${tool}_error`] = `调 ${tool} 失败: ${String(e.message || e).slice(0, 300)}`; }\n  }\n  return out;\n}\n\nasync function spawnFleet() {\n  const sub = $(\"subname\").value.trim();\n  const parent = $(\"parent\").value.trim() || $(\"name\").value.trim();\n  if (!sub || !parent) { show($(\"fleet\"), \"请填写子名与父名。\"); return; }\n  const base = $(\"endpoint\").value.trim().replace(/\\/+$/, \"\");\n  show($(\"fleet\"), `正在请求 ${base}/fleet/spawn：${sub}.${parent} …`);\n  try {\n    const r = await fetch(`${base}/fleet/spawn`, {\n      method: \"POST\",\n      headers: { \"content-type\": \"application/json\" },\n      body: JSON.stringify({ subname: sub, parent }),\n    });\n    show($(\"fleet\"), { http_status: r.status, ...(await r.json()) });\n  } catch (e) {\n    show($(\"fleet\"), `调 /fleet/spawn 失败: ${String(e.message || e).slice(0, 300)}`);\n  }\n}\n\nasync function run() {\n  const name = $(\"name\").value.trim();\n  if (!name) { show($(\"ens\"), \"请先输入 ENS 名字。\"); return; }\n  show($(\"ens\"), \"正在 Sepolia ENSv2 链上解析 \" + name + \" …\");\n  show($(\"caps\"), \"等待链上解析完成…\");\n  show($(\"mcp\"), \"等待链上解析完成…\");\n  const ens = await resolveName(name);\n  show($(\"ens\"), ens);\n  const fromRecord = extractEndpointUrl(ens[\"agent-endpoint\"]);\n  const base = fromRecord || $(\"endpoint\").value.trim();\n  if (fromRecord) $(\"endpoint\").value = fromRecord;\n  if (!$(\"parent\").value.trim()) $(\"parent\").value = name;\n  show($(\"caps\"), \"正在取端点 agent.json …\");\n  show($(\"mcp\"), \"正在请求端点 \" + base + \" …\");\n  const mcp = await callEndpoint(base);\n  show($(\"caps\"), mcp.agent_card ?? { error: mcp.agent_card_error ?? \"未取到 agent.json\" });\n  show($(\"mcp\"), mcp);\n}\n\n$(\"go\").addEventListener(\"click\", run);\n$(\"spawn\").addEventListener(\"click\", spawnFleet);\ndocument.querySelectorAll(\".example\").forEach((b) =>\n  b.addEventListener(\"click\", () => { $(\"name\").value = b.dataset.name; run(); }));\n$(\"name\").addEventListener(\"keydown\", (e) => { if (e.key === \"Enter\") run(); });\n</script>\n</body>\n</html>\n" is replaced at build time by build-worker.py with
// JSON.stringify() of web/index.html. Placeholder line below.
const FRONTEND_HTML = "<!doctype html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>P-018 ENS Agent Directory — 发现页</title>\n<style>\n  body { font-family: system-ui, -apple-system, \"Segoe UI\", sans-serif; max-width: 760px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; color: #1a1a1a; }\n  h1 { font-size: 1.4rem; }\n  input[type=text] { width: 100%; padding: .6rem; font-size: 1rem; box-sizing: border-box; }\n  button { padding: .6rem 1.2rem; font-size: 1rem; margin-top: .5rem; cursor: pointer; }\n  .row { display: flex; gap: .5rem; align-items: center; margin-top: .5rem; flex-wrap: wrap; }\n  .row label { font-size: .9rem; color: #555; }\n  .row input { flex: 1; min-width: 200px; padding: .45rem; font-size: .95rem; }\n  pre { background: #f4f4f4; padding: .8rem; overflow-x: auto; white-space: pre-wrap; word-break: break-word; border-radius: 6px; }\n  .ok { color: #0a7d2c; } .err { color: #b00020; } .muted { color: #666; font-size: .9rem; }\n  section { margin-top: 1.5rem; }\n  .example { margin-right: .4rem; }\n</style>\n</head>\n<body>\n<h1>P-018 ENS Agent Directory — 发现页</h1>\n<p class=\"muted\">\n  输入任意 ENS 名，页面经 <b>Sepolia ENSv2 Universal Resolver</b> 实时链上解析（viem，CDN 加载），\n  再实际请求该名字 agent-endpoint 记录里的 MCP 端点。展示：地址、agent-context、\n  agent-endpoint、ERC-8004 agent-registration 注册信息、偏好收款资产与链（payment-asset /\n  payment-chain）、以及端点 live agent.json 能力公布。所有数据均为实时查询结果，不写死。\n</p>\n\n<section>\n  <label for=\"name\">ENS 名字</label>\n  <input id=\"name\" type=\"text\" value=\"vitalik.eth\" placeholder=\"例如 vitalik.eth\" spellcheck=\"false\">\n  <div>\n    <button id=\"go\">查询</button>\n    <span class=\"muted\">示例：</span>\n    <button class=\"example\" data-name=\"vitalik.eth\">vitalik.eth</button>\n    <button class=\"example\" data-name=\"ens.eth\">ens.eth</button>\n    <button class=\"example\" data-name=\"nick.eth\">nick.eth</button>\n  </div>\n  <div class=\"row\">\n    <label for=\"endpoint\">MCP 端点（默认本地，解析到 agent-endpoint 记录后自动替换）</label>\n    <input id=\"endpoint\" type=\"text\" value=\"http://localhost:8787\" spellcheck=\"false\">\n  </div>\n  <p class=\"muted\">启动方式：<code>npx serve web -l 3000</code> 后打开 http://localhost:3000，或直接用浏览器打开本文件。需要联网（CDN 加载 viem + Sepolia 公共 RPC）。</p>\n</section>\n\n<section>\n  <h2>1. 链上解析（Sepolia ENSv2）</h2>\n  <pre id=\"ens\">尚未查询。</pre>\n</section>\n\n<section>\n  <h2>2. 能力公布（agent.json / A2A + MCP）</h2>\n  <pre id=\"caps\">尚未查询。</pre>\n</section>\n\n<section>\n  <h2>3. 端点实时调用</h2>\n  <pre id=\"mcp\">尚未查询。</pre>\n</section>\n\n<section>\n  <h2>4. 舰队：spawn 新子名 agent（演示）</h2>\n  <p class=\"muted\">\n    发子名是链上写操作，须父名持有者签名。本端点不存私钥、不会伪造成功；\n    未接签名器时后端如实返回 501，页面原样展示。签名器由链上那路接通后，此表单即刻可用。\n  </p>\n  <div class=\"row\">\n    <label for=\"subname\">子名</label>\n    <input id=\"subname\" type=\"text\" value=\"scout1\" spellcheck=\"false\">\n    <label for=\"parent\">父名</label>\n    <input id=\"parent\" type=\"text\" value=\"\" placeholder=\"父 ENS 名，如 myagent.eth\" spellcheck=\"false\">\n    <button id=\"spawn\">Spawn 子名 agent</button>\n  </div>\n  <pre id=\"fleet\">尚未操作。</pre>\n</section>\n\n<script type=\"module\">\nimport { createPublicClient, http, fallback } from \"https://esm.sh/viem@2.38.3\";\nimport { sepolia } from \"https://esm.sh/viem@2.38.3/chains\";\n\n// 公共 Sepolia RPC（免 key），按顺序回退。\nconst RPCS = [\n  \"https://ethereum-sepolia-rpc.publicnode.com\",\n  \"https://rpc.sepolia.org\",\n  \"https://rpc2.sepolia.org\",\n  \"https://eth-sepolia.public.blastapi.io\",\n  \"https://sepolia.drpc.org\",\n];\nconst client = createPublicClient({\n  chain: sepolia,\n  transport: fallback(RPCS.map((u) => http(u, { timeout: 20_000 }))),\n});\n\nconst $ = (id) => document.getElementById(id);\nconst show = (el, obj) => { el.textContent = typeof obj === \"string\" ? obj : JSON.stringify(obj, null, 2); };\nconst tryJson = (s) => { try { return JSON.parse(s); } catch { return s; } };\n\nasync function resolveName(name) {\n  const out = { name, network: \"sepolia\", resolver: \"ENSv2 Universal Resolver (viem getEnsAddress/getEnsText)\", queried_at: new Date().toISOString() };\n  try {\n    out.address = await client.getEnsAddress({ name });\n  } catch (e) { out.address_error = String(e.message || e).slice(0, 300); }\n  // Text records, each read live from the chain. Missing record => null (not an error).\n  // agent-context / agent-endpoint: agent metadata + MCP endpoint.\n  // agent-registration: ERC-8004 registration info (registry id etc., written by the chain lane).\n  // payment-asset / payment-chain: preferred payment asset & chain.\n  const keys = [\"agent-context\", \"agent-endpoint\", \"agent-registration\", \"payment-asset\", \"payment-chain\"];\n  for (const key of keys) {\n    try {\n      const v = await client.getEnsText({ name, key });\n      out[key] = v === null ? null : tryJson(v);\n      out[`${key}_raw`] = v;\n    } catch (e) { out[`${key}_error`] = String(e.message || e).slice(0, 300); }\n  }\n  // Chain-verification hint for ERC-8004: point at the Sepolia explorer page\n  // for the resolved address so a reviewer can verify the record on-chain.\n  if (out.address) {\n    out.verify_onchain = `https://sepolia.etherscan.io/address/${out.address}`;\n    out.ens_app = `https://sepolia.app.ens.domains/${name}`;\n  }\n  return out;\n}\n\n// 从 agent-endpoint 记录里抽出 MCP 端点 URL：支持 JSON {\"mcp\": \"...\"}、\n// {\"agent-endpoint\": ...}、纯 URL 字符串等形式；抽不到就沿用输入框里的值。\nfunction extractEndpointUrl(parsed) {\n  if (!parsed) return null;\n  if (typeof parsed === \"string\" && /^https?:\\/\\//.test(parsed)) return parsed;\n  if (typeof parsed === \"object\") {\n    for (const k of [\"mcp\", \"url\", \"endpoint\", \"agent-endpoint\"]) {\n      const v = parsed[k];\n      if (typeof v === \"string\" && /^https?:\\/\\//.test(v)) return v;\n    }\n    if (parsed.mcp && typeof parsed.mcp === \"object\" && typeof parsed.mcp.url === \"string\") return parsed.mcp.url;\n  }\n  return null;\n}\n\nasync function callEndpoint(base) {\n  const out = { endpoint: base, queried_at: new Date().toISOString() };\n  const clean = base.replace(/\\/+$/, \"\");\n  try {\n    const r = await fetch(`${clean}/health`);\n    out.health_status = r.status;\n    out.health = await r.json();\n  } catch (e) { out.health_error = `调 /health 失败: ${String(e.message || e).slice(0, 300)}`; return out; }\n  // Capability announcement: fetch the live agent card (A2A discovery + MCP list).\n  try {\n    const r = await fetch(`${clean}/.well-known/agent.json`);\n    out.agent_card = await r.json();\n  } catch (e) { out.agent_card_error = `取 agent.json 失败: ${String(e.message || e).slice(0, 300)}`; }\n  for (const tool of [\"time\", \"crypto-price\"]) {\n    try {\n      const r = await fetch(`${clean}/mcp`, {\n        method: \"POST\",\n        headers: { \"content-type\": \"application/json\" },\n        body: JSON.stringify({ jsonrpc: \"2.0\", id: Date.now(), method: \"tools/call\", params: { name: tool, arguments: {} } }),\n      });\n      const j = await r.json();\n      out[tool] = j.result?.structuredContent ?? j.result ?? j.error ?? j;\n    } catch (e) { out[`${tool}_error`] = `调 ${tool} 失败: ${String(e.message || e).slice(0, 300)}`; }\n  }\n  return out;\n}\n\nasync function spawnFleet() {\n  const sub = $(\"subname\").value.trim();\n  const parent = $(\"parent\").value.trim() || $(\"name\").value.trim();\n  if (!sub || !parent) { show($(\"fleet\"), \"请填写子名与父名。\"); return; }\n  const base = $(\"endpoint\").value.trim().replace(/\\/+$/, \"\");\n  show($(\"fleet\"), `正在请求 ${base}/fleet/spawn：${sub}.${parent} …`);\n  try {\n    const r = await fetch(`${base}/fleet/spawn`, {\n      method: \"POST\",\n      headers: { \"content-type\": \"application/json\" },\n      body: JSON.stringify({ subname: sub, parent }),\n    });\n    show($(\"fleet\"), { http_status: r.status, ...(await r.json()) });\n  } catch (e) {\n    show($(\"fleet\"), `调 /fleet/spawn 失败: ${String(e.message || e).slice(0, 300)}`);\n  }\n}\n\nasync function run() {\n  const name = $(\"name\").value.trim();\n  if (!name) { show($(\"ens\"), \"请先输入 ENS 名字。\"); return; }\n  show($(\"ens\"), \"正在 Sepolia ENSv2 链上解析 \" + name + \" …\");\n  show($(\"caps\"), \"等待链上解析完成…\");\n  show($(\"mcp\"), \"等待链上解析完成…\");\n  const ens = await resolveName(name);\n  show($(\"ens\"), ens);\n  const fromRecord = extractEndpointUrl(ens[\"agent-endpoint\"]);\n  const base = fromRecord || $(\"endpoint\").value.trim();\n  if (fromRecord) $(\"endpoint\").value = fromRecord;\n  if (!$(\"parent\").value.trim()) $(\"parent\").value = name;\n  show($(\"caps\"), \"正在取端点 agent.json …\");\n  show($(\"mcp\"), \"正在请求端点 \" + base + \" …\");\n  const mcp = await callEndpoint(base);\n  show($(\"caps\"), mcp.agent_card ?? { error: mcp.agent_card_error ?? \"未取到 agent.json\" });\n  show($(\"mcp\"), mcp);\n}\n\n$(\"go\").addEventListener(\"click\", run);\n$(\"spawn\").addEventListener(\"click\", spawnFleet);\ndocument.querySelectorAll(\".example\").forEach((b) =>\n  b.addEventListener(\"click\", () => { $(\"name\").value = b.dataset.name; run(); }));\n$(\"name\").addEventListener(\"keydown\", (e) => { if (e.key === \"Enter\") run(); });\n</script>\n</body>\n</html>\n";

const COIN_ID_TO_CODE = { ethereum: "ETH", bitcoin: "BTC", usdc: "USDC", tether: "USDT" };

async function fetchJson(url) {
  const r = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const TOOLS = [
  {
    name: "time",
    description:
      "Returns the server's current UTC time, taken at call time.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "crypto-price",
    description:
      "Returns the live ETH/USD price fetched at call time from public, key-free price APIs (Coinbase first, CoinGecko fallback), plus the fetch timestamp. Fails with an explicit error if both upstreams are unreachable.",
    inputSchema: {
      type: "object",
      properties: {
        ids: {
          type: "string",
          description:
            "Comma-separated coin ids (default: ethereum; ethereum/bitcoin/usdc/tether mapped to currency codes).",
        },
        vs_currencies: {
          type: "string",
          description:
            "Comma-separated vs currencies (default: usd).",
        },
      },
      additionalProperties: false,
    },
  },
];

function nowIso() {
  return new Date().toISOString();
}

function agentCard(origin) {
  return {
    name: "p-018-ens-agent-directory",
    url: origin,
    provider: "Dreamscape / P-018 ENS Agent Directory (Cloudflare Worker)",
    version: "1.0.0",
    capabilities: ["mcp", "a2a", "time", "crypto-price"],
    skills: ["time", "crypto-price"],
    endpoints: {
      health: `${origin}/health`,
      mcp: `${origin}/mcp`,
      tools: `${origin}/mcp/tools`,
      fleet_spawn: `${origin}/fleet/spawn`,
    },
    discovery: {
      a2a: "agent card (this file) — A2A discovery via /.well-known/agent.json",
      mcp: "JSON-RPC 2.0 at /mcp (initialize / tools/list / tools/call)",
    },
    network: "sepolia (ENS Universal Resolver)",
    note: "Cloudflare Worker demo. No real money, no accounts, no KYC.",
  };
}

function frontendHtml(origin) {
  return FRONTEND_HTML
    .replace(
      'value="http://localhost:8787"',
      `value="${origin}"`,
    )
    .replace(
      "MCP 端点（默认本地，解析到 agent-endpoint 记录后自动替换）",
      "MCP 端点（默认本页同源，解析到 agent-endpoint 记录后自动替换）",
    )
    .replace(
      "启动方式：<code>npx serve web -l 3000</code> 后打开 http://localhost:3000，或直接用浏览器打开本文件。需要联网（CDN 加载 viem + Sepolia 公共 RPC）。",
      "托管于 Cloudflare Worker，本页同源即 MCP 端点。需要联网（CDN 加载 viem + Sepolia 公共 RPC）。",
    );
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

function jsonResponse(status, obj) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS },
  });
}

function jsonError(status, message, code = "error") {
  return jsonResponse(status, { ok: false, error: { code, message } });
}

async function toolTime() {
  return { utc: nowIso(), unix: Math.floor(Date.now() / 1000) };
}

async function toolCryptoPrice(args = {}) {
  const ids = typeof args.ids === "string" && args.ids ? args.ids : "ethereum";
  const vs =
    typeof args.vs_currencies === "string" && args.vs_currencies
      ? args.vs_currencies
      : "usd";
  const firstId = ids.split(",")[0].trim().toLowerCase();
  const code = COIN_ID_TO_CODE[firstId] ?? firstId.toUpperCase();
  const vsUpper = vs.split(",")[0].trim().toUpperCase();
  // Primary: Coinbase exchange-rates (key-free). Works from the Cloudflare
  // Workers edge, where CoinGecko answers 403.
  try {
    const up = await fetchJson(
      `https://api.coinbase.com/v2/exchange-rates?currency=${encodeURIComponent(code)}`,
    );
    const price = Number(up?.data?.rates?.[vsUpper]);
    if (Number.isFinite(price)) {
      return {
        ids,
        vs_currencies: vs,
        price,
        currency: vsUpper,
        source: "coinbase",
        fetched_at: nowIso(),
      };
    }
    throw new Error(`Coinbase response missing ${code}/${vsUpper}`);
  } catch (err1) {
    // Fallback: CoinGecko (works from some networks, blocked from Workers edge).
    try {
      const up = await fetchJson(
        `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=${encodeURIComponent(vs)}`,
      );
      const price = up?.[firstId]?.[vs.toLowerCase()];
      if (typeof price === "number") {
        return {
          ids,
          vs_currencies: vs,
          price,
          currency: vsUpper,
          source: "coingecko",
          fetched_at: nowIso(),
        };
      }
      throw new Error(
        `CoinGecko response missing ${firstId}.${vs.toLowerCase()}`,
      );
    } catch (err2) {
      // Explicit failure — never fabricate a price.
      throw Object.assign(
        new Error(
          `Price upstream failed (coinbase: ${err1.message}; coingecko: ${err2.message})`,
        ),
        { code: "UPSTREAM_ERROR", status: 502 },
      );
    }
  }
}

const TOOL_IMPL = { time: toolTime, "crypto-price": toolCryptoPrice };

async function callTool(name, args) {
  const impl = TOOL_IMPL[name];
  if (!impl) {
    throw Object.assign(new Error(`Unknown tool: ${name}`), {
      code: "UNKNOWN_TOOL",
      status: 400,
    });
  }
  return impl(args ?? {});
}

async function handleMcp(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "Request body is not valid JSON", "PARSE_ERROR");
  }

  if (typeof body.tool === "string") {
    try {
      const result = await callTool(body.tool, body.args);
      return jsonResponse(200, { ok: true, tool: body.tool, result });
    } catch (err) {
      return jsonError(err.status ?? 500, err.message, err.code ?? "TOOL_ERROR");
    }
  }

  const id = body.id ?? null;
  const method = body.method;
  const ok = (result) =>
    jsonResponse(200, { jsonrpc: "2.0", id, result });
  const rpcErr = (code, message) =>
    jsonResponse(200, { jsonrpc: "2.0", id, error: { code, message } });

  try {
    switch (method) {
      case "initialize":
        return ok({
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "p-018-ens-agent-directory", version: "1.0.0" },
        });
      case "tools/list":
        return ok({ tools: TOOLS });
      case "tools/call": {
        const name = body.params?.name;
        const args = body.params?.arguments ?? {};
        const result = await callTool(name, args);
        return ok({
          content: [{ type: "text", text: JSON.stringify(result) }],
          structuredContent: result,
        });
      }
      default:
        return rpcErr(-32601, `Method not found: ${method}`);
    }
  } catch (err) {
    return rpcErr(err.code === "UNKNOWN_TOOL" ? -32602 : -32603, err.message);
  }
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const origin = url.origin;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...CORS } });
    }

    try {
      if (request.method === "GET" && (path === "/" || path === "/index.html")) {
        return new Response(frontendHtml(origin), {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8", ...CORS },
        });
      }
      if (request.method === "GET" && path === "/.well-known/agent.json") {
        return jsonResponse(200, agentCard(origin));
      }
      if (request.method === "GET" && path === "/health") {
        return jsonResponse(200, { ok: true, time: nowIso() });
      }
      if (request.method === "GET" && path === "/mcp/tools") {
        return jsonResponse(200, { ok: true, tools: TOOLS });
      }
      if (request.method === "POST" && path === "/mcp") {
        return handleMcp(request);
      }
      if (request.method === "POST" && path === "/fleet/spawn") {
        let body = {};
        try {
          body = await request.json();
        } catch {
          body = {};
        }
        return jsonResponse(501, {
          ok: false,
          error: {
            code: "SIGNER_NOT_CONFIGURED",
            message:
              "Spawning a subname agent is an on-chain write that requires the parent ENS name owner's signer. No signer is configured on this endpoint, so no subname was issued. Wire the chain lane's signer (owner wallet) to enable this route.",
          },
          requested: {
            subname: typeof body.subname === "string" ? body.subname : null,
            parent: typeof body.parent === "string" ? body.parent : null,
          },
        });
      }
      return jsonError(404, `Not found: ${request.method} ${path}`, "NOT_FOUND");
    } catch (err) {
      return jsonError(500, `Internal error: ${err.message}`, "INTERNAL_ERROR");
    }
  },
};

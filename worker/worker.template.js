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

// __FRONTEND_HTML_JSON__ is replaced at build time by build-worker.py with
// JSON.stringify() of web/index.html. Placeholder line below.
const FRONTEND_HTML = __FRONTEND_HTML_JSON__;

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

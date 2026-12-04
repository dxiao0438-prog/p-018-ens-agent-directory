/**
 * P-018 ENS Agent Directory — minimal MCP/HTTP endpoint.
 * Node 24, zero dependencies (built-in `http` + global `fetch` only).
 *
 * Run:  npm start          (listens on PORT env or 8787)
 *
 * Endpoints (all JSON unless noted):
 *   GET  /.well-known/agent.json   Agent card (name, url, provider, version,
 *                                  capabilities, skills). `url` is filled in
 *                                  from PUBLIC_URL env when the tunnel is up,
 *                                  otherwise falls back to http://localhost:8787.
 *   GET  /health                   {"ok":true,"time":"<ISO UTC now>"}
 *   GET  /mcp/tools               List of available tools (name, description,
 *                                  inputSchema) — same list as JSON-RPC tools/list.
 *   POST /mcp                     JSON-RPC 2.0. Methods:
 *                                   - "initialize"   -> protocol handshake
 *                                   - "tools/list"   -> tool list
 *                                   - "tools/call"   -> call a tool
 *                                     params: {name, arguments}
 *                                 A plain {"tool":"time","args":{}} body is
 *                                 also accepted as a convenience shorthand.
 *   POST /fleet/spawn              Fleet (subname subtree) management stub:
 *                                 issuing a real subname is an on-chain write
 *                                 that needs the parent name owner's signer.
 *                                 This endpoint deliberately does NOT sign
 *                                 anything; it returns 501 with the exact
 *                                 reason until the chain lane wires a signer.
 *                                 (No private key is ever stored here.)
 *
 * Tools (all live, never hard-coded):
 *   time          Server's current UTC time, taken at call time.
 *   crypto-price  Live ETH/USD price fetched at call time from public,
 *                 key-free price APIs — Coinbase exchange-rates first
 *                 (CoinGecko blocks Cloudflare Workers edge IPs with 403,
 *                 verified 2026-12-05), CoinGecko as fallback.
 *                 If both upstreams fail, the call returns an explicit
 *                 error — it never fabricates a price.
 */

import http from "node:http";

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? "0.0.0.0";
// PUBLIC_URL is set to the localtunnel https URL once the tunnel is up.
const PUBLIC_URL =
  process.env.PUBLIC_URL ?? `http://localhost:${PORT}`;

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
          description: "Comma-separated vs currencies (default: usd).",
        },
      },
      additionalProperties: false,
    },
  },
];

const AGENT_CARD = {
  name: "p-018-ens-agent-directory",
  url: PUBLIC_URL,
  provider: "Dreamscape / P-018 ENS Agent Directory (local dev build)",
  version: "1.0.0",
  capabilities: ["mcp", "a2a", "time", "crypto-price"],
  skills: ["time", "crypto-price"],
  endpoints: {
    health: `${PUBLIC_URL}/health`,
    mcp: `${PUBLIC_URL}/mcp`,
    tools: `${PUBLIC_URL}/mcp/tools`,
    fleet_spawn: `${PUBLIC_URL}/fleet/spawn`,
  },
  discovery: {
    // The agent card at /.well-known/agent.json doubles as the A2A agent card:
    // any A2A client can discover this agent's capabilities from it.
    a2a: "agent card (this file) — A2A discovery via /.well-known/agent.json",
    mcp: "JSON-RPC 2.0 at /mcp (initialize / tools/list / tools/call)",
  },
  network: "sepolia (ENS Universal Resolver)",
  note: "Local development endpoint. No real money, no accounts, no KYC.",
};

function nowIso() {
  return new Date().toISOString();
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

function sendError(res, status, message, code = "error") {
  sendJson(res, status, { ok: false, error: { code, message } });
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  return JSON.parse(text);
}

// --- Tool implementations (live data only) -------------------------------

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

// --- JSON-RPC 2.0 handler for POST /mcp ---------------------------------

async function handleMcp(req, res) {
  let body;
  try {
    body = await readBody(req);
  } catch {
    return sendError(res, 400, "Request body is not valid JSON", "PARSE_ERROR");
  }

  // Convenience shorthand: {"tool":"time","args":{}}
  if (typeof body.tool === "string") {
    try {
      const result = await callTool(body.tool, body.args);
      return sendJson(res, 200, { ok: true, tool: body.tool, result });
    } catch (err) {
      return sendError(res, err.status ?? 500, err.message, err.code ?? "TOOL_ERROR");
    }
  }

  const id = body.id ?? null;
  const method = body.method;
  const ok = (result) =>
    sendJson(res, 200, { jsonrpc: "2.0", id, result });
  const rpcErr = (code, message) =>
    sendJson(res, 200, { jsonrpc: "2.0", id, error: { code, message } });

  try {
    switch (method) {
      case "initialize":
        return ok({
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: AGENT_CARD.name, version: AGENT_CARD.version },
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

// --- HTTP server ----------------------------------------------------------

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type",
    });
    return res.end();
  }

  try {
    if (req.method === "GET" && path === "/.well-known/agent.json") {
      return sendJson(res, 200, AGENT_CARD);
    }
    if (req.method === "GET" && path === "/health") {
      return sendJson(res, 200, { ok: true, time: nowIso() });
    }
    if (req.method === "GET" && path === "/mcp/tools") {
      return sendJson(res, 200, { ok: true, tools: TOOLS });
    }
    if (req.method === "POST" && path === "/mcp") {
      return handleMcp(req, res);
    }
    if (req.method === "POST" && path === "/fleet/spawn") {
      // Fleet spawn: issuing a subname (e.g. scout1.<parent>.eth) is an
      // on-chain write on Sepolia that must be signed by the parent name
      // owner. This server holds no private key and will not invent one.
      // Returns 501 until the chain lane wires a signer; the frontend
      // surfaces this message verbatim instead of faking a success.
      let body = {};
      try {
        body = await readBody(req);
      } catch {
        body = {};
      }
      return sendJson(res, 501, {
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
    if (req.method === "GET" && path === "/") {
      return sendJson(res, 200, {
        name: AGENT_CARD.name,
        version: AGENT_CARD.version,
        docs: "See server/index.js header comments.",
        endpoints: ["/.well-known/agent.json", "/health", "/mcp/tools", "/mcp"],
      });
    }
    return sendError(res, 404, `Not found: ${req.method} ${path}`, "NOT_FOUND");
  } catch (err) {
    console.error(err);
    return sendError(res, 500, `Internal error: ${err.message}`, "INTERNAL_ERROR");
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[p-018] listening on http://${HOST}:${PORT}`);
  console.log(`[p-018] public url: ${PUBLIC_URL}`);
  console.log(`[p-018] agent card: ${PUBLIC_URL}/.well-known/agent.json`);
});

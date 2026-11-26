// SurePay server: serves the built frontend and relays gasless payments.
//
//   node server/server.mjs
//
// Env:
//   PORT                 listen port (default 3000)
//   CONFIG_PATH          path to config.json written by scripts/seed.mjs
//                        (default: ../public/config.json relative to this file)
//   RELAYER_PRIVATE_KEY  key that pays gas for relayed payments. On the local
//                        demo chain an anvil demo key is used automatically;
//                        on Aevum testnet (44005) a dedicated funded test
//                        wallet is required — public anvil keys are refused.
//
// Relayer rails (the relayer pays gas for strangers, so it is strict):
//   - only InvoicePayments.payInvoiceWithAuthorization on our contract
//   - amount is read from the invoice on-chain, never from the request
//   - invoice must be Open; the call is simulated before sending
//   - signature window must be ≤ 1 hour and not yet expired
//   - per-IP and per-payer rate limits + a daily cap (in memory)

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, defineChain, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import abis from "../src/lib/abis.json" with { type: "json" };

const here = dirname(fileURLToPath(import.meta.url));
const DIST = join(here, "..", "dist");
const CONFIG_PATH = process.env.CONFIG_PATH || join(here, "..", "public", "config.json");
const PORT = Number(process.env.PORT || 3000);

// Anvil's public demo keys (worthless, local only).
const ANVIL_KEYS = new Set([
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
  "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a",
]);

function loadConfig() {
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
  } catch {
    return {};
  }
}

const config = loadConfig();
const networks = {};
for (const key of ["aevum", "demo"]) {
  const n = config[key];
  if (n?.contracts?.invoices) networks[key] = n;
}

function chainOf(n) {
  return defineChain({
    id: n.chainId,
    name: n.name,
    nativeCurrency: { name: n.nativeSymbol || "ETH", symbol: n.nativeSymbol || "ETH", decimals: 18 },
    rpcUrls: { default: { http: [n.rpcUrl] } },
  });
}

function relayerFor(n) {
  let key = process.env.RELAYER_PRIVATE_KEY;
  if (!key && n.chainId !== 44005) key = [...ANVIL_KEYS][3]; // local demo relayer (anvil #3)
  if (!key) return null;
  if (n.chainId === 44005 && ANVIL_KEYS.has(key.toLowerCase())) {
    console.error("[relay] refusing public anvil key on Aevum testnet");
    return null;
  }
  const account = privateKeyToAccount(key);
  return {
    account,
    wallet: createWalletClient({ account, chain: chainOf(n), transport: http(n.rpcUrl) }),
    public: createPublicClient({ chain: chainOf(n), transport: http(n.rpcUrl) }),
  };
}

const relayers = {};
for (const [key, n] of Object.entries(networks)) {
  const r = relayerFor(n);
  if (r) relayers[key] = r;
}

// --- rate limiting (in memory; single-process demo server) ---
const hits = new Map(); // key -> [timestamps]
const DAILY_CAP = 200;
let relayedToday = 0;
let relayDay = new Date().toDateString();

function rateLimited(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  return arr.length > max;
}

const invoicesAbi = abis.InvoicePayments;

async function handleRelay(req, res, body) {
  const send = (code, obj) => {
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(obj));
  };

  const today = new Date().toDateString();
  if (today !== relayDay) {
    relayDay = today;
    relayedToday = 0;
  }
  if (relayedToday >= DAILY_CAP) return send(429, { error: "Daily relay cap reached. Pay with gas instead." });

  const ip = req.socket.remoteAddress || "unknown";
  if (rateLimited(`ip:${ip}`, 10, 60_000)) return send(429, { error: "Too many requests. Wait a minute." });

  const { invoiceId, from, validAfter, validBefore, v, r, s, network: netKey } = body || {};
  if (!/^0x[0-9a-fA-F]{64}$/.test(invoiceId || "") || !/^0x[0-9a-fA-F]{40}$/.test(from || "")) {
    return send(400, { error: "Malformed request." });
  }
  if (rateLimited(`payer:${from.toLowerCase()}`, 5, 60_000)) {
    return send(429, { error: "Too many requests for this payer. Wait a minute." });
  }

  // Pick the network: explicit key, else the only configured one, else demo.
  const key = netKey && relayers[netKey] ? netKey : relayers.demo ? "demo" : Object.keys(relayers)[0];
  const relayer = key && relayers[key];
  if (!relayer) return send(503, { error: "Relayer is not configured on this server." });
  const n = networks[key];

  const now = Math.floor(Date.now() / 1000);
  const vb = Number(validBefore);
  if (!Number.isFinite(vb) || vb <= now) return send(400, { error: "Signature already expired. Sign again." });
  if (vb - now > 3600) return send(400, { error: "Signature window too long (max 1 hour)." });

  try {
    const inv = await relayer.public.readContract({
      address: n.contracts.invoices,
      abi: invoicesAbi,
      functionName: "getInvoice",
      args: [invoiceId],
    });
    if (inv.merchant === "0x0000000000000000000000000000000000000000") {
      return send(404, { error: "Invoice not found on this network." });
    }
    if (Number(inv.status) !== 0) return send(409, { error: "Invoice is not open." });

    const call = {
      account: relayer.account,
      address: n.contracts.invoices,
      abi: invoicesAbi,
      functionName: "payInvoiceWithAuthorization",
      args: [invoiceId, from, BigInt(validAfter || 0), BigInt(validBefore), Number(v), r, s],
    };
    await relayer.public.simulateContract(call);
    const hash = await relayer.wallet.writeContract({ ...call, ...(n.chainId === 44005 ? { type: "legacy" } : {}) });
    relayedToday += 1;
    return send(200, { txHash: hash, network: key });
  } catch (e) {
    const msg = e?.shortMessage || e?.message || "Relay failed.";
    console.error("[relay]", msg);
    return send(400, { error: msg.length > 200 ? msg.slice(0, 200) : msg });
  }
}

// --- static file serving ---
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".map": "application/json",
};

async function serveStatic(req, res, urlPath) {
  let rel = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, "");
  if (rel === "/" || rel === ".") rel = "/index.html";
  let filePath = join(DIST, rel);
  if (!existsSync(filePath)) filePath = join(DIST, "index.html"); // SPA fallback
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { "content-type": MIME[extname(filePath)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "POST" && url.pathname === "/api/relay") {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 64_000) req.destroy();
    });
    req.on("end", () => {
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: "Invalid JSON." }));
      }
      handleRelay(req, res, body);
    });
    return;
  }
  if (req.method === "GET" && url.pathname === "/config.json") {
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    return res.end(JSON.stringify(config));
  }
  if (req.method === "GET" && url.pathname === "/api/health") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(
      JSON.stringify({
        ok: true,
        networks: Object.keys(networks),
        relayers: Object.fromEntries(Object.entries(relayers).map(([k, r]) => [k, r.account.address])),
      }),
    );
  }
  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`SurePay server on http://127.0.0.1:${PORT}`);
  console.log("networks:", Object.keys(networks).join(", ") || "(none configured)");
  for (const [k, r] of Object.entries(relayers)) console.log(`relayer[${k}]: ${r.account.address}`);
});

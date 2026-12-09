// Pluck x402 + MCP starter client — zero dependencies, Node >= 18.
//
// Pluck (https://plucklive.com) exposes ecommerce / TikTok Shop agent APIs
// two ways:
//   1. A hosted MCP server:  https://plucklive.com/api/mcp
//   2. Pay-per-call x402 v2 endpoints under /api/x402/* (Base USDC),
//      also reachable with an `x-pluck-key` header.
//
// Every x402 endpoint answers an unpaid request with HTTP 402 and a
// machine-readable challenge (JSON body + base64 `Payment-Required`
// header). That makes the whole catalog safely previewable for free:
// you can inspect price, network, asset and payee before spending a cent.

export const PLUCK_BASE = 'https://plucklive.com';
export const PLUCK_MCP_URL = `${PLUCK_BASE}/api/mcp`;

/** Catalog of live x402 endpoints (mirrors https://plucklive.com/agents). */
export const ENDPOINTS = [
  { path: '/api/x402/url-markdown', method: 'GET', priceUsd: 0.002, params: ['url'], summary: 'Clean Markdown, title, headings, price, links & JSON-LD from any URL' },
  { path: '/api/x402/email-verify', method: 'GET', priceUsd: 0.002, params: ['email'], summary: 'RFC syntax, live DNS MX, disposable/role check, provider' },
  { path: '/api/x402/domain-intel', method: 'GET', priceUsd: 0.002, params: ['domain'], summary: 'DNS A/MX/NS, SPF/DMARC, DNS provider, HTTPS security headers' },
  { path: '/api/x402/github-repo', method: 'GET', priceUsd: 0.003, params: ['repo'], summary: 'Stars, forks, license, topics, latest release, README excerpt' },
  { path: '/api/x402/store-tech-stack', method: 'GET', priceUsd: 0.003, params: ['url'], summary: 'Shopify/Woo/Webflow, payment rails, TikTok/Meta pixels, apps' },
  { path: '/api/x402/reddit-thread', method: 'GET', priceUsd: 0.004, params: ['url'], summary: 'Reddit post + top 15 comments as clean JSON' },
  { path: '/api/x402/seo-meta-audit', method: 'GET', priceUsd: 0.005, params: ['url'], summary: 'Technical SEO + AI/GEO readiness score (0-100) with fixes' },
  { path: '/api/x402/shopify-extract', method: 'GET', priceUsd: 0.005, params: ['url'], summary: 'Price, currency, variants, stock, images & facts from a store' },
  { path: '/api/x402/tiktok-compliance', method: 'GET', priceUsd: 0.005, params: ['script'], summary: 'TikTok Shop / UGC policy violation screener' },
  { path: '/api/x402/score-hook', method: 'GET', priceUsd: 0.01, params: ['hook'], summary: '0-3s TikTok retention score & verdict for an opening hook' },
  { path: '/api/x402/tiktok-script', method: 'GET', priceUsd: 0.02, params: ['product'], summary: '3 viral opening hooks + timed 30s shot-by-shot script' },
  { path: '/api/x402/objection-replies', method: 'GET', priceUsd: 0.02, params: ['product', 'objection'], summary: '5 buyer objection replies (EN + FR) with camera cue' },
  { path: '/api/x402/competitor-audit', method: 'GET', priceUsd: 0.03, params: ['url'], summary: 'CRO score, missing trust signals, checkout blockers, hooks' },
  { path: '/api/x402/product-pack', method: 'GET', priceUsd: 0.05, params: ['url'], summary: 'Grounded AI shopping host spec sheet + spoken intro' },
];

export function endpointByPath(path) {
  return ENDPOINTS.find((e) => e.path === path) ?? null;
}

export function buildUrl(path, params = {}) {
  const url = new URL(path, PLUCK_BASE);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  return url.toString();
}

/** Decode a base64 `Payment-Required` header value into the challenge object. */
export function decodePaymentRequired(headerValue) {
  if (!headerValue) return null;
  const json = Buffer.from(headerValue, 'base64').toString('utf8');
  return JSON.parse(json);
}

/** USDC has 6 decimals; x402 `amount` is in atomic units. */
export function atomicToUsd(amount) {
  return Number(amount) / 1e6;
}

/**
 * Preview an endpoint for free: performs the unpaid request and returns
 * the parsed 402 challenge. Never spends anything.
 */
export async function previewChallenge(path, params = {}, fetchImpl = fetch) {
  const url = buildUrl(path, params);
  const res = await fetchImpl(url, { headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => null);
  const challenge =
    decodePaymentRequired(res.headers.get('payment-required')) ?? body;
  return { url, status: res.status, challenge };
}

/** One-line human summary of a 402 challenge, handy for logs/agent traces. */
export function summarizeChallenge(challenge) {
  const accept = challenge?.accepts?.[0];
  if (!accept) return 'no payment terms in challenge';
  return [
    `x402 v${challenge.x402Version}`,
    `${atomicToUsd(accept.amount)} USDC`,
    `network ${accept.network}`,
    `asset ${accept.asset}`,
    `payTo ${accept.payTo}`,
  ].join(' · ');
}

/**
 * Call an endpoint for real. Requires either:
 *   - `apiKey` (sent as `x-pluck-key`), or
 *   - your own x402 payment flow: pass a `fetchImpl` wrapped with
 *     @x402/fetch (see README) and leave `apiKey` unset.
 * Without either, the server replies 402 and this returns the challenge.
 */
export async function callEndpoint(path, params = {}, { apiKey, fetchImpl = fetch } = {}) {
  const url = buildUrl(path, params);
  const headers = { Accept: 'application/json' };
  if (apiKey) headers['x-pluck-key'] = apiKey;
  const res = await fetchImpl(url, { headers });
  const data = await res.json().catch(() => null);
  return { url, status: res.status, data };
}

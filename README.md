# Pluck MCP + x402 Starter

A clean, runnable starter for building ecommerce / TikTok Shop agents on
[Pluck](https://plucklive.com) — via its hosted MCP server or its
pay-per-call x402 APIs. Zero dependencies, Node ≥ 18.

- Pluck: https://plucklive.com
- Agents & x402 developer hub: https://plucklive.com/agents
- MCP server: `https://plucklive.com/api/mcp` (official registry: `com.plucklive/pluck`)

> Built as an open-source example for a Pluck Taskmarket bounty.

## Option A — MCP (Claude Code / Cursor / Claude Desktop)

One-line install in Claude Code:

```bash
claude mcp add --transport http pluck https://plucklive.com/api/mcp
```

Or paste into Claude Desktop / Cursor / Codex MCP config
(see [`.mcp.json`](.mcp.json) in this repo):

```json
{
  "mcpServers": {
    "pluck": {
      "url": "https://plucklive.com/api/mcp"
    }
  }
}
```

Tools include `extract_url_markdown`, `extract_shopify_product`,
`audit_seo_geo_meta`, `detect_store_tech_stack`, `verify_email`,
`inspect_domain_intel`, `inspect_github_repo` and TikTok hook scoring.
Full manifest snapshot: [`samples/mcp-manifest.json`](samples/mcp-manifest.json).

## Option B — x402 pay-per-call APIs (this repo's code)

Every `/api/x402/*` endpoint answers an unpaid request with **HTTP 402**
and a machine-readable challenge (price, network, asset, payee), so you
can preview the whole catalog for free before spending anything:

```bash
node examples/preview.mjs domain-intel plucklive.com
node examples/preview.mjs url-markdown https://example.com
node examples/preview.mjs score-hook "Stop buying bitter matcha"
node examples/store-audit.mjs https://example.com
```

Real output captured live from plucklive.com on 2026-12-09
(full JSON in [`samples/`](samples/)):

```text
$ node examples/preview.mjs domain-intel plucklive.com
GET https://plucklive.com/api/x402/domain-intel?domain=plucklive.com
HTTP 402 — x402 v2 · 0.002 USDC · network eip155:8453 · asset 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 · payTo 0xF6e3166Bf52751813215A0e2BF2f96B6f7DdC228
```

### Paying for a call

Two ways, both supported by [`src/pluck.mjs`](src/pluck.mjs):

1. **`x-pluck-key` header** — set `PLUCK_KEY` and the examples run for real:

   ```bash
   PLUCK_KEY=<your-key> node examples/store-audit.mjs https://your-store.com
   ```

2. **x402 v2 (Base USDC)** — wrap `fetch` with `@x402/fetch` so the 402
   challenge is answered with a signed USDC authorization automatically:

   ```js
   import { wrapFetchWithPayment } from '@x402/fetch';
   import { callEndpoint } from './src/pluck.mjs';

   const fetchWithPayment = wrapFetchWithPayment(fetch, signer); // your viem signer
   const { status, data } = await callEndpoint(
     '/api/x402/score-hook',
     { hook: 'Stop buying bitter matcha' },
     { fetchImpl: fetchWithPayment },
   );
   ```

## Endpoint catalog

| Endpoint | Price | Returns |
| --- | --- | --- |
| `GET /api/x402/url-markdown?url=` | $0.002 | Clean Markdown, title, headings, price, links, JSON-LD |
| `GET /api/x402/email-verify?email=` | $0.002 | Syntax, live MX, disposable/role check, provider |
| `GET /api/x402/domain-intel?domain=` | $0.002 | DNS A/MX/NS, SPF/DMARC, provider, HTTPS headers |
| `GET /api/x402/github-repo?repo=` | $0.003 | Stars, forks, license, topics, latest release |
| `GET /api/x402/store-tech-stack?url=` | $0.003 | Platform, payment rails, TikTok/Meta pixels, apps |
| `GET /api/x402/reddit-thread?url=` | $0.004 | Post + top 15 comments as clean JSON |
| `GET /api/x402/seo-meta-audit?url=` | $0.005 | SEO + AI/GEO readiness score (0–100) with fixes |
| `GET /api/x402/shopify-extract?url=` | $0.005 | Price, currency, variants, stock, images, facts |
| `GET /api/x402/tiktok-compliance?script=` | $0.005 | TikTok Shop / UGC policy violation screener |
| `GET /api/x402/score-hook?hook=` | $0.01 | 0–3s TikTok retention score & verdict |
| `GET /api/x402/tiktok-script?product=` | $0.02 | 3 hooks + timed 30s shot-by-shot script |
| `GET /api/x402/objection-replies?product=&objection=` | $0.02 | 5 objection replies (EN + FR) + camera cue |
| `GET /api/x402/competitor-audit?url=` | $0.03 | CRO score, trust signals, checkout blockers |
| `GET /api/x402/product-pack?url=` | $0.05 | AI shopping host spec sheet + spoken intro |

Discovery: https://plucklive.com/.well-known/x402.json ·
https://plucklive.com/.well-known/mcp.json ·
https://plucklive.com/openapi.json

## Layout

```text
src/pluck.mjs            zero-dependency client (catalog, 402 preview, calls)
examples/preview.mjs     free live preview of any endpoint
examples/store-audit.mjs multi-step storefront audit workflow
samples/                 real JSON captured live from plucklive.com
test/pluck.test.mjs      node:test suite (mocked fetch, no network)
.mcp.json                ready-to-use MCP client config
```

## Tests

```bash
npm test
```

## License

MIT — see [LICENSE](LICENSE).

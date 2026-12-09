#!/usr/bin/env node
// A tiny agent workflow: audit a storefront end-to-end.
// 1. Preview every step for free (402 challenges) and total the cost.
// 2. If PLUCK_KEY is set, run the calls for real with the x-pluck-key.
//
// Usage:
//   node examples/store-audit.mjs https://example.com
//   PLUCK_KEY=... node examples/store-audit.mjs https://your-store.com
import { callEndpoint, previewChallenge, summarizeChallenge } from '../src/pluck.mjs';

const storeUrl = process.argv[2] ?? 'https://example.com';
const steps = [
  ['/api/x402/url-markdown', { url: storeUrl }],
  ['/api/x402/store-tech-stack', { url: storeUrl }],
  ['/api/x402/seo-meta-audit', { url: storeUrl }],
  ['/api/x402/shopify-extract', { url: storeUrl }],
];

let total = 0;
for (const [path, params] of steps) {
  const { status, challenge } = await previewChallenge(path, params);
  console.log(`${path} -> HTTP ${status} · ${summarizeChallenge(challenge)}`);
  total += Number(challenge?.accepts?.[0]?.amount ?? 0) / 1e6;
}
console.log(`Total for all ${steps.length} calls: $${total.toFixed(3)} USDC on Base`);

if (process.env.PLUCK_KEY) {
  for (const [path, params] of steps) {
    const { status, data } = await callEndpoint(path, params, { apiKey: process.env.PLUCK_KEY });
    console.log(`\n${path} -> HTTP ${status}`);
    console.log(JSON.stringify(data, null, 2).slice(0, 2000));
  }
} else {
  console.log('\nSet PLUCK_KEY to run these calls for real, or pay per call via x402 (see README).');
}

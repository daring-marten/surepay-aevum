#!/usr/bin/env node
// Free live preview of a Pluck x402 endpoint: prints the 402 challenge
// (price, network, asset, payee) without spending anything.
//
// Usage:
//   node examples/preview.mjs domain-intel plucklive.com
//   node examples/preview.mjs url-markdown https://example.com
//   node examples/preview.mjs score-hook "Stop buying bitter matcha"
import { ENDPOINTS, previewChallenge, summarizeChallenge } from '../src/pluck.mjs';

const [name, value] = process.argv.slice(2);
const endpoint = ENDPOINTS.find((e) => e.path.endsWith(`/${name}`));

if (!endpoint || !value) {
  console.error('Usage: node examples/preview.mjs <endpoint> <value>');
  console.error('Endpoints:', ENDPOINTS.map((e) => e.path.split('/').pop()).join(', '));
  process.exit(1);
}

const param = endpoint.params[0];
const { url, status, challenge } = await previewChallenge(endpoint.path, { [param]: value });

console.log(`GET ${url}`);
console.log(`HTTP ${status} — ${summarizeChallenge(challenge)}`);
console.log(JSON.stringify(challenge, null, 2));

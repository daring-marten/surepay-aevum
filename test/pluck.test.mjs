import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ENDPOINTS,
  atomicToUsd,
  buildUrl,
  decodePaymentRequired,
  endpointByPath,
  previewChallenge,
  summarizeChallenge,
} from '../src/pluck.mjs';

const sampleChallenge = {
  x402Version: 2,
  error: 'Payment Required via x402 v2 (Base USDC) or pass x-pluck-key header.',
  resource: { url: 'https://plucklive.com/api/x402/domain-intel?domain=plucklive.com', method: 'GET' },
  accepts: [
    {
      scheme: 'exact',
      network: 'eip155:8453',
      amount: '2000',
      asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      payTo: '0xF6e3166Bf52751813215A0e2BF2f96B6f7DdC228',
      maxTimeoutSeconds: 300,
      extra: { name: 'USD Coin', version: '2' },
    },
  ],
};

test('catalog covers the documented x402 endpoints', () => {
  assert.ok(ENDPOINTS.length >= 14);
  for (const e of ENDPOINTS) {
    assert.match(e.path, /^\/api\/x402\//);
    assert.ok(e.priceUsd > 0);
    assert.ok(e.params.length >= 1);
  }
});

test('buildUrl encodes params', () => {
  assert.equal(
    buildUrl('/api/x402/score-hook', { hook: 'Stop buying bitter matcha' }),
    'https://plucklive.com/api/x402/score-hook?hook=Stop+buying+bitter+matcha',
  );
});

test('atomic USDC conversion', () => {
  assert.equal(atomicToUsd('2000'), 0.002);
  assert.equal(atomicToUsd('50000'), 0.05);
});

test('decodePaymentRequired round-trips base64 JSON', () => {
  const encoded = Buffer.from(JSON.stringify(sampleChallenge)).toString('base64');
  assert.deepEqual(decodePaymentRequired(encoded), sampleChallenge);
  assert.equal(decodePaymentRequired(null), null);
});

test('summarizeChallenge names price, network and payee', () => {
  const s = summarizeChallenge(sampleChallenge);
  assert.match(s, /0\.002 USDC/);
  assert.match(s, /eip155:8453/);
  assert.match(s, /0xF6e3166Bf52751813215A0e2BF2f96B6f7DdC228/);
});

test('previewChallenge parses a mocked 402 response', async () => {
  const encoded = Buffer.from(JSON.stringify(sampleChallenge)).toString('base64');
  const fakeFetch = async () =>
    new Response(JSON.stringify(sampleChallenge), {
      status: 402,
      headers: { 'Content-Type': 'application/json', 'Payment-Required': encoded },
    });
  const { status, challenge } = await previewChallenge(
    '/api/x402/domain-intel',
    { domain: 'plucklive.com' },
    fakeFetch,
  );
  assert.equal(status, 402);
  assert.equal(challenge.accepts[0].amount, '2000');
});

test('endpointByPath finds known endpoints only', () => {
  assert.equal(endpointByPath('/api/x402/score-hook').priceUsd, 0.01);
  assert.equal(endpointByPath('/api/x402/nope'), null);
});

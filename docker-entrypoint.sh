#!/bin/sh
# Wait for the demo chain, deploy + seed contracts, then serve the app.
set -e

RPC="${RPC_URL:-http://chain:8545}"
echo "waiting for chain at $RPC ..."
node -e "
const url = process.env.RPC_URL || 'http://chain:8545';
const deadline = Date.now() + 120000;
(async () => {
  for (;;) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }),
      });
      const j = await r.json();
      if (j.result) { console.log('chain ready:', j.result); return; }
    } catch {}
    if (Date.now() > deadline) { console.error('chain did not come up'); process.exit(1); }
    await new Promise((res) => setTimeout(res, 1000));
  }
})();
"

echo "deploying + seeding demo contracts ..."
node scripts/deploy.mjs

echo "starting SurePay server ..."
exec node server/server.mjs

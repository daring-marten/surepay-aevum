// End-to-end gasless relay test against the local demo stack.
// Signs an EIP-3009 authorization as demo payer #2 (Globex) for the open
// sample invoice, posts it to the relayer, and verifies on-chain payment.
import { createPublicClient, defineChain, http, parseSignature } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import abis from "../src/lib/abis.json" with { type: "json" };

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(here, "..", "public", "config.json"), "utf8")).demo;
const chain = defineChain({
  id: cfg.chainId, name: cfg.name,
  nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [cfg.rpcUrl] } },
});
const pub = createPublicClient({ chain, transport: http(cfg.rpcUrl) });
const payer = privateKeyToAccount(cfg.demoAccounts[2].privateKey);
const invoiceId = cfg.sampleInvoices[1]; // the open 89.50 invoice

const inv = await pub.readContract({ address: cfg.contracts.invoices, abi: abis.InvoicePayments, functionName: "getInvoice", args: [invoiceId] });
console.log("invoice status before:", Number(inv.status), "amount:", inv.amount.toString());

const nonce = await pub.readContract({ address: cfg.contracts.invoices, abi: abis.InvoicePayments, functionName: "authorizationNonce", args: [invoiceId] });
const validBefore = BigInt(Math.floor(Date.now() / 1000) + 600);
const signature = await payer.signTypedData({
  domain: { name: "tUSD8", version: "2", chainId: cfg.chainId, verifyingContract: cfg.contracts.token },
  types: {
    ReceiveWithAuthorization: [
      { name: "from", type: "address" }, { name: "to", type: "address" }, { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" }, { name: "validBefore", type: "uint256" }, { name: "nonce", type: "bytes32" },
    ],
  },
  primaryType: "ReceiveWithAuthorization",
  message: { from: payer.address, to: cfg.contracts.invoices, value: inv.amount, validAfter: 0n, validBefore, nonce },
});
const { v, r, s, yParity } = parseSignature(signature);
const res = await fetch("http://127.0.0.1:3000/api/relay", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    invoiceId, from: payer.address, validAfter: "0", validBefore: validBefore.toString(),
    v: v !== undefined ? Number(v) : 27 + (yParity ?? 0), r, s, network: "demo",
  }),
});
const data = await res.json();
console.log("relay response:", res.status, data);
if (!res.ok) process.exit(1);

await pub.waitForTransactionReceipt({ hash: data.txHash });
const after = await pub.readContract({ address: cfg.contracts.invoices, abi: abis.InvoicePayments, functionName: "getInvoice", args: [invoiceId] });
console.log("invoice status after:", Number(after.status), "paidBy:", after.paidBy);
const bal = await pub.readContract({ address: cfg.contracts.token, abi: abis.MockUSD8, functionName: "balanceOf", args: [after.merchant] });
console.log("merchant balance:", bal.toString());
console.log(Number(after.status) === 1 ? "GASLESS FLOW OK" : "FAILED");

import { parseSignature } from "viem";
import abis from "./abis.json";
import { getLogsChunked } from "./logs.js";

export const registryAbi = abis.PayeeRegistry;
export const invoicesAbi = abis.InvoicePayments;
export const erc20Abi = abis.ERC20;
export const mockAbi = abis.MockUSD8;

const invoiceCreatedEvent = invoicesAbi.find((x) => x.type === "event" && x.name === "InvoiceCreated");
const invoicePaidEvent = invoicesAbi.find((x) => x.type === "event" && x.name === "InvoicePaid");

export async function fetchInvoice(publicClient, invoicesAddr, invoiceId) {
  const inv = await publicClient.readContract({
    address: invoicesAddr,
    abi: invoicesAbi,
    functionName: "getInvoice",
    args: [invoiceId],
  });
  return normalizeInvoice(invoiceId, inv);
}

export function normalizeInvoice(id, inv) {
  return {
    id,
    merchant: inv.merchant,
    payer: inv.payer,
    amount: inv.amount,
    createdAt: Number(inv.createdAt),
    dueDate: Number(inv.dueDate),
    paidAt: Number(inv.paidAt),
    paidBy: inv.paidBy,
    status: Number(inv.status),
    description: inv.description,
  };
}

/** All invoices created by a merchant, newest first (via chunked event scan). */
export async function fetchMerchantInvoices(publicClient, invoicesAddr, merchant, fromBlock = 0n) {
  const logs = await getLogsChunked(publicClient, {
    address: invoicesAddr,
    event: invoiceCreatedEvent,
    args: { merchant },
    fromBlock: BigInt(fromBlock || 0),
  });
  const ids = logs.map((l) => l.args.invoiceId).reverse();
  const out = [];
  for (const id of ids) out.push(await fetchInvoice(publicClient, invoicesAddr, id));
  return out;
}

/** Recent payments across the contract (activity feed). */
export async function fetchRecentPayments(publicClient, invoicesAddr, limit = 8, fromBlock = 0n) {
  const logs = await getLogsChunked(publicClient, {
    address: invoicesAddr,
    event: invoicePaidEvent,
    fromBlock: BigInt(fromBlock || 0),
  });
  return logs
    .slice(-limit)
    .reverse()
    .map((l) => ({
      invoiceId: l.args.invoiceId,
      payer: l.args.payer,
      amount: l.args.amount,
      txHash: l.transactionHash,
      blockNumber: l.blockNumber,
    }));
}

export async function fetchPayeeName(publicClient, registryAddr, address) {
  const [name, registered] = await publicClient.readContract({
    address: registryAddr,
    abi: registryAbi,
    functionName: "nameOf",
    args: [address],
  });
  return { name, registered };
}

export async function tokenBalance(publicClient, tokenAddr, address) {
  return publicClient.readContract({
    address: tokenAddr,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [address],
  });
}

/** EIP-712 typed data for an EIP-3009 ReceiveWithAuthorization (tUSD8 domain). */
export function receiveAuthorizationTypedData({ chainId, token, from, to, value, validAfter, validBefore, nonce }) {
  return {
    domain: { name: "tUSD8", version: "2", chainId, verifyingContract: token },
    types: {
      ReceiveWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "ReceiveWithAuthorization",
    message: { from, to, value, validAfter, validBefore, nonce },
  };
}

/**
 * Gasless payment: the payer signs an EIP-3009 authorization; the relayer
 * submits it and pays gas. Returns the relay response ({ txHash }).
 */
export async function payGasless({ walletClient, publicClient, network, invoice, relayerUrl }) {
  const { contracts } = network;
  const from = walletClient.account.address;
  const nonce = await publicClient.readContract({
    address: contracts.invoices,
    abi: invoicesAbi,
    functionName: "authorizationNonce",
    args: [invoice.id],
  });
  const validAfter = 0n;
  const validBefore = BigInt(Math.floor(Date.now() / 1000) + 600);
  const signature = await walletClient.signTypedData(
    receiveAuthorizationTypedData({
      chainId: network.chainId,
      token: contracts.token,
      from,
      to: contracts.invoices,
      value: invoice.amount,
      validAfter,
      validBefore,
      nonce,
    }),
  );
  const { v, r, s, yParity } = parseSignature(signature);
  const body = {
    invoiceId: invoice.id,
    from,
    validAfter: validAfter.toString(),
    validBefore: validBefore.toString(),
    v: v !== undefined ? Number(v) : 27 + (yParity ?? 0),
    r,
    s,
  };
  const res = await fetch(relayerUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Relayer returned ${res.status}`);
  return data;
}

/** Standard payment: approve (if needed) then payInvoice. Returns tx hashes. */
export async function payStandard({ walletClient, publicClient, network, invoice }) {
  const { contracts } = network;
  const from = walletClient.account.address;
  const allowance = await publicClient.readContract({
    address: contracts.token,
    abi: erc20Abi,
    functionName: "allowance",
    args: [from, contracts.invoices],
  });
  const hashes = [];
  const legacy = network.chainId === 44005 ? { type: "legacy" } : {};
  if (allowance < invoice.amount) {
    const approveHash = await walletClient.writeContract({
      address: contracts.token,
      abi: erc20Abi,
      functionName: "approve",
      args: [contracts.invoices, invoice.amount],
      ...legacy,
    });
    hashes.push(approveHash);
    await publicClient.waitForTransactionReceipt({ hash: approveHash });
  }
  const payHash = await walletClient.writeContract({
    address: contracts.invoices,
    abi: invoicesAbi,
    functionName: "payInvoice",
    args: [invoice.id],
    ...legacy,
  });
  hashes.push(payHash);
  const receipt = await publicClient.waitForTransactionReceipt({ hash: payHash });
  return { hashes, receipt };
}

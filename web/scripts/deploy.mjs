// Deploy + seed SurePay.
//
// Local demo (default): deploys MockUSD8 + PayeeRegistry + InvoicePayments to
// a local anvil chain, funds the demo accounts, registers a demo merchant,
// creates sample invoices, and writes public/config.json.
//
//   anvil --hardfork shanghai --chain-id 440050 &
//   npm run seed
//
// Aevum testnet: deploys PayeeRegistry + InvoicePayments against the real
// tUSD8 using the funded deployer key (never printed), then writes the
// "aevum" section of public/config.json.
//
//   DEPLOYER_KEY_FILE=../../secrets/deployer.txt npm run seed -- --testnet
//
// Env: RPC_URL (default http://127.0.0.1:8545; testnet default
// https://rpc-test.qday.info), CONFIG_PATH (default ../public/config.json).

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPublicClient, createWalletClient, defineChain, http, parseUnits } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "..", "..", "contracts", "out");
const CONFIG_PATH = process.env.CONFIG_PATH || join(here, "..", "public", "config.json");
const TESTNET = process.argv.includes("--testnet");
const AEVUM_TUSD8 = "0x456569838f1d43009A91ebA4263147Afd7233483";

const artifact = (f) => JSON.parse(readFileSync(join(OUT, f), "utf8"));
const mockArt = artifact("MockUSD8.sol/MockUSD8.json");
const registryArt = artifact("PayeeRegistry.sol/PayeeRegistry.json");
const invoicesArt = artifact("InvoicePayments.sol/InvoicePayments.json");

function loadConfig() {
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
  } catch {
    return {};
  }
}
function saveConfig(cfg) {
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
  console.log("config written:", CONFIG_PATH);
}

function keyFromCastFile(path) {
  const text = readFileSync(path, "utf8");
  const m = text.match(/Private key:\s*(0x[0-9a-fA-F]{64})/);
  if (!m) throw new Error(`No private key found in ${path}`);
  return m[1];
}

const ANVIL = [
  { label: "Merchant — Acme Design Studio", address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266", privateKey: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" },
  { label: "Payer — Northwind Traders", address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8", privateKey: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" },
  { label: "Payer — Globex GmbH", address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC", privateKey: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a" },
];

async function deploy(wallet, publicClient, art, args = []) {
  const hash = await wallet.deployContract({ abi: art.abi, bytecode: art.bytecode.object, args });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  return { address: receipt.contractAddress, txHash: hash, blockNumber: receipt.blockNumber };
}

async function main() {
  const rpcUrl = process.env.RPC_URL || (TESTNET ? "https://rpc-test.qday.info" : "http://127.0.0.1:8545");
  const probe = createPublicClient({ transport: http(rpcUrl) });
  const chainId = await probe.getChainId();
  const chain = defineChain({
    id: chainId,
    name: TESTNET ? "Aevum Testnet" : "Local Demo Chain",
    nativeCurrency: { name: TESTNET ? "tQDAY" : "ETH", symbol: TESTNET ? "tQDAY" : "ETH", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  });
  const publicClient = createPublicClient({ chain, transport: http(rpcUrl) });
  const legacy = TESTNET ? { type: "legacy" } : {};
  console.log(`chain ${chainId} via ${rpcUrl}`);

  const cfg = loadConfig();

  if (!TESTNET) {
    const deployer = privateKeyToAccount(ANVIL[0].privateKey);
    const wallet = createWalletClient({ account: deployer, chain, transport: http(rpcUrl) });

    const mock = await deploy(wallet, publicClient, mockArt);
    const registry = await deploy(wallet, publicClient, registryArt);
    const invoices = await deploy(wallet, publicClient, invoicesArt, [mock.address]);
    console.log("MockUSD8       ", mock.address);
    console.log("PayeeRegistry  ", registry.address);
    console.log("InvoicePayments", invoices.address);

    // Fund demo accounts with mock tUSD8.
    for (const a of ANVIL) {
      const h = await wallet.writeContract({
        address: mock.address, abi: mockArt.abi, functionName: "mint", args: [a.address, parseUnits("5000", 6)],
      });
      await publicClient.waitForTransactionReceipt({ hash: h });
    }

    // Merchant registers a name and creates two invoices; payer settles one.
    let h = await wallet.writeContract({
      address: registry.address, abi: registryArt.abi, functionName: "register", args: ["Acme Design Studio"],
    });
    await publicClient.waitForTransactionReceipt({ hash: h });

    const due = BigInt(Math.floor(Date.now() / 1000) + 7 * 24 * 3600);
    const mk = async (amount, desc, payerAddr) => {
      const hash = await wallet.writeContract({
        address: invoices.address, abi: invoicesArt.abi, functionName: "createInvoice",
        args: [parseUnits(amount, 6), desc, due, payerAddr],
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      const log = receipt.logs.find((l) => l.address.toLowerCase() === invoices.address.toLowerCase());
      return log.topics[1];
    };
    const inv1 = await mk("250", "Website redesign — milestone 1", ANVIL[1].address);
    const inv2 = await mk("89.50", "Logo refresh + brand sheet", "0x0000000000000000000000000000000000000000");
    console.log("sample invoices:", inv1, inv2);

    const payerWallet = createWalletClient({ account: privateKeyToAccount(ANVIL[1].privateKey), chain, transport: http(rpcUrl) });
    h = await payerWallet.writeContract({
      address: mock.address, abi: mockArt.abi, functionName: "approve", args: [invoices.address, parseUnits("250", 6)],
    });
    await publicClient.waitForTransactionReceipt({ hash: h });
    h = await payerWallet.writeContract({
      address: invoices.address, abi: invoicesArt.abi, functionName: "payInvoice", args: [inv1],
    });
    await publicClient.waitForTransactionReceipt({ hash: h });
    console.log("sample invoice paid:", h);

    cfg.demo = {
      key: "demo",
      name: "Local Demo Chain",
      chainId,
      rpcUrl: "http://127.0.0.1:8545",
      explorerUrl: "",
      nativeSymbol: "ETH",
      contracts: { token: mock.address, registry: registry.address, invoices: invoices.address },
      demoAccounts: ANVIL,
      deployBlock: 0,
      sampleInvoices: [inv1, inv2],
    };
    saveConfig(cfg);
    console.log("local demo ready.");
    return;
  }

  // --- Aevum testnet ---
  const keyFile = process.env.DEPLOYER_KEY_FILE;
  if (!keyFile || !existsSync(keyFile)) {
    throw new Error("Set DEPLOYER_KEY_FILE to the cast wallet file (mode 600).");
  }
  const deployer = privateKeyToAccount(keyFromCastFile(keyFile));
  const wallet = createWalletClient({ account: deployer, chain, transport: http(rpcUrl) });
  const balance = await publicClient.getBalance({ address: deployer.address });
  console.log("deployer", deployer.address, "balance (wei)", balance.toString());
  if (balance === 0n) throw new Error("Deployer has no tQDAY. Claim the faucet first (see STATUS.md).");

  const registry = await deploy(wallet, publicClient, registryArt);
  console.log("PayeeRegistry  ", registry.address, "tx", registry.txHash);
  const invoices = await deploy(wallet, publicClient, invoicesArt, [AEVUM_TUSD8]);
  console.log("InvoicePayments", invoices.address, "tx", invoices.txHash);

  cfg.aevum = {
    key: "aevum",
    name: "Aevum Testnet",
    chainId: 44005,
    rpcUrl: "https://rpc-test.qday.info",
    explorerUrl: "https://explorer-test.qday.info",
    nativeSymbol: "tQDAY",
    contracts: { token: AEVUM_TUSD8, registry: registry.address, invoices: invoices.address },
    demoAccounts: null,
    deployBlock: Number(registry.blockNumber),
    deploymentTxs: { registry: registry.txHash, invoices: invoices.txHash },
  };
  saveConfig(cfg);
  console.log("testnet deployment recorded.");
}

main().catch((e) => {
  console.error("deploy failed:", e?.shortMessage || e?.message || e);
  process.exit(1);
});

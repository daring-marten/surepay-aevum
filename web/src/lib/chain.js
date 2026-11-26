// Network + deployment configuration.
//
// The app supports two networks:
//   - "aevum"  : QDay Aevum Testnet (chain 44005), the real deployment.
//   - "demo"   : a local anvil chain (440050) used by the Docker demo, with
//                MockUSD8 and pre-funded demo accounts.
//
// Contract addresses come from /config.json when present (written by the
// seed/deploy scripts); otherwise the built-in defaults below are used.
// Addresses here are public testnet addresses — never put keys in this file.

export const AEVUM_TUSD8 = "0x456569838f1d43009A91ebA4263147Afd7233483";

export const NETWORKS = {
  aevum: {
    key: "aevum",
    name: "Aevum Testnet",
    chainId: 44005,
    rpcUrl: "https://rpc-test.qday.info",
    explorerUrl: "https://explorer-test.qday.info",
    nativeSymbol: "tQDAY",
    // Filled in after the testnet deployment (see README "Deployments").
    contracts: {
      token: AEVUM_TUSD8,
      registry: "",
      invoices: "",
    },
    deployBlock: 0,
    demoAccounts: null,
  },
  demo: {
    key: "demo",
    name: "Local Demo Chain",
    chainId: 440050,
    rpcUrl: "http://127.0.0.1:8545",
    explorerUrl: "",
    nativeSymbol: "ETH",
    contracts: { token: "", registry: "", invoices: "" },
    deployBlock: 0,
    // Anvil's well-known public test accounts — local demo only, worthless.
    demoAccounts: [
      {
        label: "Merchant — Acme Design Studio",
        address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
        privateKey: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
      },
      {
        label: "Payer — Northwind Traders",
        address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
        privateKey: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
      },
      {
        label: "Payer — Globex GmbH",
        address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
        privateKey: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
      },
    ],
  },
};

let runtimeConfig = null;

/** Load /config.json (seed/deploy output) once; merge over defaults. */
export async function loadConfig() {
  if (runtimeConfig) return runtimeConfig;
  let extra = {};
  try {
    const res = await fetch("/config.json", { cache: "no-store" });
    if (res.ok) extra = await res.json();
  } catch {
    /* no config file — defaults only */
  }
  runtimeConfig = {
    networks: {
      aevum: mergeNetwork(NETWORKS.aevum, extra.aevum),
      demo: mergeNetwork(NETWORKS.demo, extra.demo),
    },
    relayerUrl: extra.relayerUrl || "/api/relay",
  };
  return runtimeConfig;
}

function mergeNetwork(base, extra) {
  if (!extra) return base;
  return {
    ...base,
    ...extra,
    contracts: { ...base.contracts, ...(extra.contracts || {}) },
    demoAccounts: extra.demoAccounts || base.demoAccounts,
  };
}

export function txUrl(network, hash) {
  return network.explorerUrl ? `${network.explorerUrl}/tx/${hash}` : "";
}

export function addressUrl(network, address) {
  return network.explorerUrl ? `${network.explorerUrl}/address/${address}` : "";
}

// Generates src/lib/abis.json from Foundry build artifacts (contracts/out).
// Run after `forge build`:  npm run gen-abi
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "..", "contracts", "out");

const pick = (file) => JSON.parse(readFileSync(join(outDir, file), "utf8")).abi;

const abis = {
  PayeeRegistry: pick("PayeeRegistry.sol/PayeeRegistry.json"),
  InvoicePayments: pick("InvoicePayments.sol/InvoicePayments.json"),
  MockUSD8: pick("MockUSD8.sol/MockUSD8.json"),
  // Minimal ERC-20 surface the UI needs for the real tUSD8.
  ERC20: [
    { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "account", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
    { type: "function", name: "allowance", stateMutability: "view", inputs: [{ name: "owner", type: "address" }, { name: "spender", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
    { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "spender", type: "address" }, { name: "amount", type: "uint256" }], outputs: [{ name: "", type: "bool" }] },
    { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint8" }] },
    { type: "function", name: "symbol", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "string" }] },
    { type: "function", name: "DOMAIN_SEPARATOR", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "bytes32" }] },
  ],
};

writeFileSync(join(here, "..", "src", "lib", "abis.json"), JSON.stringify(abis, null, 2));
console.log("abis.json written:", Object.keys(abis).join(", "));

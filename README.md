# SurePay — Payee-Verified Invoices for Aevum

**Get paid in stablecoins, without the two fears that kill crypto payments:**
*"Am I sending money to the right person?"* and *"Do I need gas just to pay?"*

SurePay is an invoice-payments app for the **Aevum Testnet** (QDay, chain 44005)
that combines two tracks of the Aevum Builder Challenge #1 — **Invoice Payments**
and **Confirmation of Payee** — into one product:

- **Merchants** register a unique business name on-chain, create invoices
  (amount, description, due date, optional designated payer), and share a
  payment link / QR code.
- **Payers** open the link and, *before* any money moves, see exactly who
  will receive it: the merchant's **registered business name** and wallet.
  They type the name they expect to pay, and SurePay checks it —
  **✓ match**, **⚠ close match** ("did you mean…?"), or **✕ mismatch** —
  the same Confirmation-of-Payee check banks run to stop invoice fraud.
- **Payment is gasless for the payer**: they sign an EIP-3009 authorization
  and a relayer submits it. The exact invoice amount is settled on-chain,
  directly to the merchant. An approve+pay path is available as fallback.

![stack](https://img.shields.io/badge/Aevum-Testnet%2044005-0b6b4f) ![token](https://img.shields.io/badge/token-tUSD8%20(EIP--3009)-0b6b4f) ![license](https://img.shields.io/badge/license-MIT-blue)

## Quickstart

### One command (Docker)

```bash
docker compose up --build
```

Open <http://localhost:3000>. The stack starts a local demo chain
(Shanghai hardfork, like Aevum), deploys the contracts, seeds three demo
accounts (a merchant, "Acme Design Studio", and two payers), registers the
merchant's name, and creates sample invoices. Use the **demo-account
switcher** in the header — no wallet extension or testnet funds needed.

### Local development (no Docker)

Requires [Foundry](https://book.getfoundry.sh/getting-started/installation)
and Node ≥ 20.

```bash
# 1. contracts: build + test
cd contracts && forge test

# 2. demo chain + deploy + seed
anvil --hardfork shanghai --chain-id 440050 &
cd ../web && npm install && npm run seed

# 3. run the app (dev mode) or build + serve
npm run dev            # http://localhost:5173
# — or —
npm run build && npm start   # http://localhost:3000 (app + relayer)
```

### Try it on Aevum testnet

The app ships with a network switcher. Choose **Aevum Testnet**, connect a
wallet on chain 44005, and claim free test tokens from the
[faucet](https://aevum-starter-kit.vercel.app/docs/faucet) (1 tQDAY + 5 tUSD8).
Deployed contract addresses are in [Deployments](#deployments) below.

## How it works

```
 Merchant                                   Payer
 ────────                                   ─────
 register name ──► PayeeRegistry            opens /#/pay/<invoiceId>
 create invoice ─► InvoicePayments            │
 share link/QR                                ├─ reads invoice + merchant's
                                              │  registered name on-chain
                                              ├─ types expected payee name
                                              │  → ✓ match / ⚠ close / ✕ mismatch
                                              └─ signs EIP-3009 authorization
                                                   │  (no gas, no approve)
                                                   ▼
                                        Relayer (this server)
                                        simulates, checks rails,
                                        submits payInvoiceWithAuthorization
                                                   │
                                                   ▼
                                        InvoicePayments pulls the exact
                                        invoice amount (receiveWithAuthorization,
                                        nonce bound to the invoice) and
                                        settles it to the merchant.
```

### Confirmation of Payee

The `PayeeRegistry` maps a wallet to one unique business name
(case-insensitive; first-come-first-served; names can be released). The pay
page shows the registered name for the invoice's merchant and compares it
with the name the payer types:

| Verdict | Meaning |
| --- | --- |
| **Match** | Typed name equals the registered name (after normalization). |
| **Close match** | Small typo / similar name (Levenshtein-based) — "did you mean X?" |
| **Mismatch** | Different name — strong warning before paying. |
| **Unregistered** | Merchant has no registered name — pay only if you trust the address. |

This mirrors the UK Confirmation of Payee scheme that cut authorized-push-
payment fraud — brought to stablecoin invoices, where a wrong payment is
irreversible.

### Gasless payments (EIP-3009)

tUSD8 implements EIP-3009 (`receiveWithAuthorization`). The payer signs a
typed-data authorization whose **nonce is derived from the invoice id**
(`keccak256(contract, invoiceId)`), so a signature can only ever settle that
one invoice, for its exact amount, once. The relayer pays the gas and
submits; it cannot change the amount, recipient, or invoice. Relayer rails:

- only `payInvoiceWithAuthorization` on our contract;
- amount is read from the invoice on-chain, never from the request;
- the call is simulated before sending; invoice must be Open;
- signature window ≤ 1 hour; per-IP / per-payer rate limits; daily cap;
- public demo keys are refused on the real testnet.

A standard `approve` + `payInvoice` path is also supported for wallets that
prefer it.

### Contracts

| Contract | Purpose |
| --- | --- |
| `PayeeRegistry` | Unique business names ↔ wallets (`register`, `release`, `nameOf`, `resolve`, `checkPayee`). |
| `InvoicePayments` | Invoice lifecycle: `createInvoice`, `payInvoice`, `payInvoiceWithAuthorization`, `cancelInvoice`; exact-amount settlement; designated-payer restriction; own reentrancy guard. |
| `MockUSD8` | Local-only tUSD8 stand-in (ERC-20, 6 decimals, EIP-2612 + EIP-3009) for the demo chain and tests. **Never deployed to testnet.** |

The contracts have **zero external Solidity dependencies** — no OpenZeppelin,
no forge-std — so the whole codebase is auditable in one sitting and builds
with a bare `forge build`. 23 unit tests cover name uniqueness, the full
invoice lifecycle, gasless sign/settle/replay/expiry/wrong-signer cases, and
access control (`forge test`).

## Deployments

### Aevum Testnet (chain 44005)

| Item | Address / tx |
| --- | --- |
| tUSD8 (official) | `0x456569838f1d43009A91ebA4263147Afd7233483` |
| PayeeRegistry | [`0xc106cfd0e996d0643aae10a8482c3e403923d89b`](https://explorer-test.qday.info/address/0xc106cfd0e996d0643aae10a8482c3e403923d89b) (deploy tx `0x1d3a3df1edffe3df6b5ece25a1e2932e3bc1b78376cdb3e74d8e6d5b0b191012`) |
| InvoicePayments | [`0xca19cf5dc3b9ed08be2ba7ec232dbfc7124837f8`](https://explorer-test.qday.info/address/0xca19cf5dc3b9ed08be2ba7ec232dbfc7124837f8) (deploy tx `0x5fc4b15ecff5bf1751b54e3663e57ee69d1701e0b5255f25f6dba01f3003cb8b`, block 4479348) |

Explorer: <https://explorer-test.qday.info> · RPC: `https://rpc-test.qday.info`
(Note: explorer contract verification is not live yet; addresses + this repo
are the source of truth.)

### Local demo chain (chain 440050)

Deployed automatically by `docker compose up` / `npm run seed` to the
deterministic anvil addresses; demo accounts are anvil's public test keys
(worthless, local only).

## Repository layout

```
contracts/   Foundry project (solc 0.8.24, Shanghai, optimizer 200)
  src/         PayeeRegistry, InvoicePayments, interfaces, MockUSD8
  test/        23 tests (own minimal cheatcode interface — no forge-std)
  script/      Deploy.s.sol
web/         Vite + React + viem frontend, Node relayer server
  src/         app (dashboard, pay page, activity, how-it-works)
  server/      static hosting + /api/relay (gasless relayer)
  scripts/     deploy.mjs (local seed + testnet deploy), gen-abi, test-relay
Dockerfile / docker-compose.yml   one-command demo
```

## Security notes

- Testnet only. This code has not been audited; do not use with real funds.
- The relayer is a gas payer, not a custodian: it cannot redirect funds —
  the EIP-3009 authorization binds payer, amount, recipient (the invoice
  contract), and invoice-bound nonce, and the contract settles the exact
  invoice amount to the merchant.
- The demo chain uses anvil's public keys; the server refuses those keys on
  chain 44005.
- Invoice data (description, amount) is public on-chain, as with any
  on-chain invoicing.

## Limitations & roadmap

- **Name squatting**: first-come-first-served names can be squatted; a
  production version would add verification (e.g. DNS TXT / KYB) and a
  dispute process.
- **Relayer availability**: gasless payment depends on the relayer being
  funded and online; the approve+pay fallback always works.
- **Single token**: tUSD8 only for now; the contract takes the token at
  construction, so multi-token support is a redeploy away.
- Roadmap: partial payments & installments, recurring invoices, payment
  receipts as NFTs, merchant analytics, ERC-4337 account abstraction.

## License

MIT — see [LICENSE](LICENSE). Attribution and third-party notes:
[NOTICE.md](NOTICE.md).

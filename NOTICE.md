# Third-party notices

SurePay is original code written for the Aevum Builder Challenge #1
(QDay / DoraHacks). All Solidity contracts, tests, frontend, and server code
in this repository were written from scratch for this project.

References and standards used (no code copied):

- **Aevum Starter Kit** (PQA Labs, MIT) — used as documentation/reference
  for Aevum testnet parameters (chain 44005, tUSD8 address, EIP-712 domain,
  RPC/faucet details, Shanghai hardfork, legacy transactions, 1,000-block
  `eth_getLogs` limit). The kit's example `Checkout.sol` informed the
  problem space; SurePay's contracts are an independent implementation.
- **EIP-3009** (Transfer With Authorization), **EIP-2612** (Permit),
  **EIP-712** (Typed Structured Data Hashing) — public Ethereum standards;
  `MockUSD8` is an original implementation of these interfaces for local
  testing.
- **Confirmation of Payee** — the payee-name checking UX is modeled on the
  UK Pay.UK Confirmation of Payee scheme (match / close match / no match).

Software dependencies (installed via npm / Foundry, not vendored):

- Foundry (forge/cast/anvil) — MIT/Apache-2.0
- viem, React, Vite, qrcode — MIT
- solc 0.8.24 — GPL-3.0 (compiler only; not part of the distributed code)

Demo accounts in the local demo chain are Foundry anvil's well-known public
test keys. They hold no value and are used only on the local chain; the
relayer server refuses them on Aevum testnet.

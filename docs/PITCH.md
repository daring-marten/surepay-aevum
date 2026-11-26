# SurePay — 3–5 分钟路演脚本大纲（给 Amara）

> Aevum Builder Challenge #1 前 5 名需在 2026-12-15 06:00 UTC（北京时间 14:00）
> 做 3–5 分钟线上路演。以下按 4 分钟设计，留 1 分钟缓冲。建议用英文讲（评委
> 为国际团队），每段给了英文台词要点 + 屏幕演示动作。演示前先本地
> `docker compose up` 打开 http://localhost:3000 并备好测试网页面。

## 0:00–0:30 开场：问题（30 秒）

**台词要点**：Stablecoin payments are fast and cheap — but two fears stop
businesses: "Am I paying the right person?" and "Why do I need gas to pay?"
One wrong address and the money is gone forever. Invoice fraud works
exactly this way.

**屏幕**：SurePay 首页（hero 区）。

## 0:30–1:00 产品一句话（30 秒）

**台词要点**：SurePay is payee-verified invoicing on Aevum. Merchants
register a business name on-chain and send invoice links. Before paying,
the payer sees the registered name and gets a Confirmation-of-Payee check —
the same protection banks use — and pays gaslessly with one signature.

**屏幕**：指一下首页三张卡片（Register / Create / Pay）。

## 1:00–2:30 现场演示（90 秒）——核心段落

1. **商家视角**（30 秒）：切到 "Merchant — Acme Design Studio"，展示已注册
   的商家名和发票列表；新建一张发票（金额 120，描述 "Landing page design"），
   展示生成的付款链接 + 二维码。
   - 台词：The merchant creates an invoice in seconds and shares a link or QR.
2. **付款人视角 — CoP 检查**（30 秒）：切到 "Payer — Northwind Traders"，
   打开付款链接。在 "Who do you expect to pay?" 里先故意输错一个名字
   （如 "Acme Design Studo" 或完全不同的 "Globex"），展示 ⚠ close match /
   ✕ mismatch 警告；再输对，展示 ✓ Name matches。
   - 台词：This is the moment that stops fraud. A typo warns you; a wrong
     name stops you.
3. **免 gas 付款**（30 秒）：点 "Pay 120.00 tUSD8 — no gas needed"，只签名
   一次，展示收据（付款人、金额、交易哈希）。切回商家账户，发票状态变 Paid，
   余额增加。
   - 台词：One signature. No gas, no approve. The exact invoice amount
     settles on-chain to the merchant.

## 2:30–3:15 技术与安全（45 秒）

**台词要点**：
- Two contracts: PayeeRegistry (unique business names) and
  InvoicePayments (invoice lifecycle + exact-amount settlement).
- Gasless via EIP-3009: the signature's nonce is bound to the invoice, so
  it can only settle that invoice, for that amount, once. The relayer pays
  gas but cannot redirect a single cent.
- Zero external Solidity dependencies, 23 unit tests, deployed on Aevum
  testnet (chain 44005) with tUSD8.

**屏幕**：README 的架构图 / 测试网浏览器合约页（如已部署）。

## 3:15–3:45 商业价值与路线图（30 秒）

**台词要点**：Freelancers and small businesses already invoice in
stablecoins — SurePay makes it safe enough for mainstream use. Next:
verified names (anti-squatting), partial payments, recurring invoices,
receipt NFTs.

## 3:45–4:00 收尾（15 秒）

**台词要点**：SurePay — pay the right person, every time, without gas.
Thank you.

## 评委可能提问（备答）

- **名字被抢注怎么办？** MVP 是先到先得；生产版加 DNS/KYB 验证 + 争议流程
  （README 路线图已写）。
- **Relayer 挂了怎么办？** 有 approve+pay 备用路径；relayer 只付 gas，
  不托管资金，签名绑定发票+金额，无法挪用。
- **为什么在 Aevum？** tUSD8 原生支持 EIP-3009（免 gas 签名付款），
  测试网完整可用，适合支付类产品快速验证。
- **和普通转账区别？** 发票生命周期（到期/取消/指定付款人）+ 付款前
  收款人核验 + 链上收据，普通转账都没有。

## 演示前检查清单

- [ ] `docker compose up` 正常，http://localhost:3000 可打开
- [ ] 演示账户切换正常；样本发票在列表里
- [ ] 测试网合约地址已填入 README（如已部署），浏览器页可打开
- [ ] 备用方案：录一段 90 秒演示视频存本地，网络出问题时播放

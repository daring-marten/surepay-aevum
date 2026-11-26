import { Icon } from "../components/Icons.jsx";

export function HowPage() {
  return (
    <main className="page narrow">
      <h1 className="page-title">How SurePay works</h1>

      <section className="card prose">
        <h2>The problem</h2>
        <p>
          Paying a stablecoin invoice today means copying a 42-character address and hoping. One wrong character —
          or a look-alike address planted by clipboard malware or an impersonator — and the money is gone forever.
          Banks solved this years ago with <strong>Confirmation of Payee</strong>: before you send, the bank checks
          that the name you typed matches the account you are paying. Crypto payments never got that check. SurePay
          brings it to Aevum.
        </p>
      </section>

      <section className="card prose">
        <h2>The flow</h2>
        <ol className="steps">
          <li>
            <strong>Register your name.</strong> A merchant registers a unique business name in the on-chain
            PayeeRegistry, bound to their address.
          </li>
          <li>
            <strong>Create an invoice.</strong> Amount, description, due date, optionally restricted to one payer.
            The merchant shares a link or QR code.
          </li>
          <li>
            <strong>Verify the payee.</strong> The payment page shows the registered name behind the address. The
            payer types who they expect to pay and gets a match / close-match / no-match verdict before signing.
          </li>
          <li>
            <strong>Pay — with or without gas.</strong> Standard approve-and-pay, or gasless: one EIP-3009
            signature and a relayer submits it. The signature is bound to the invoice and amount, so it cannot be
            replayed or redirected.
          </li>
          <li>
            <strong>Receipt on-chain.</strong> The InvoicePaid event, transaction hash, and explorer link are the
            receipt. Both sides can verify settlement independently.
          </li>
        </ol>
      </section>

      <section className="card prose">
        <h2>Under the hood</h2>
        <ul className="ticks">
          <li><Icon name="shield" size={15} /> <span><strong>PayeeRegistry</strong> — unique, case-insensitive business names; one per address; release and re-register supported.</span></li>
          <li><Icon name="receipt" size={15} /> <span><strong>InvoicePayments</strong> — invoice lifecycle (open / paid / cancelled), exact-amount settlement straight to the merchant, payer restriction, reentrancy-guarded.</span></li>
          <li><Icon name="bolt" size={15} /> <span><strong>Gasless via EIP-3009</strong> — the payer signs <em>ReceiveWithAuthorization</em> with a nonce bound to the invoice id; the relayer only submits that one call, for that exact amount, after simulation, with rate limits and a daily cap.</span></li>
          <li><Icon name="check" size={15} /> <span><strong>tUSD8</strong> — Aevum&rsquo;s test stablecoin (6 decimals, EIP-2612 + EIP-3009). All settlement happens on Aevum testnet (chain 44005).</span></li>
        </ul>
        <p className="muted small">
          Contracts are deployed on Aevum testnet; addresses and transaction hashes are in the README. The local
          Docker demo runs the same code against a local chain with a mock tUSD8.
        </p>
      </section>
    </main>
  );
}

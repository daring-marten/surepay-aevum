import { useEffect, useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { fetchRecentPayments } from "../lib/contracts.js";
import { fmtAmount, friendlyError, shortAddress } from "../lib/format.js";
import { txUrl } from "../lib/chain.js";

export function ActivityPage({ network, wallet }) {
  const { publicClient } = wallet;
  const { contracts } = network;
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!contracts.invoices) {
        setLoading(false);
        return;
      }
      try {
        const rows = await fetchRecentPayments(publicClient, contracts.invoices, 12, network.deployBlock || 0);
        if (alive) setPayments(rows);
      } catch (e) {
        if (alive) setError(friendlyError(e));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [publicClient, contracts.invoices]);

  return (
    <main className="page narrow">
      <h1 className="page-title">Recent payments</h1>
      <p className="muted">Latest invoice settlements on {network.name}, straight from the chain.</p>
      <section className="card">
        {loading ? (
          <p className="muted">Loading…</p>
        ) : error ? (
          <p className="warn-line"><Icon name="alert" size={15} /> {error}</p>
        ) : payments.length === 0 ? (
          <p className="muted">No payments yet on this network.</p>
        ) : (
          <div className="invoice-list">
            {payments.map((p) => (
              <article key={p.txHash + p.invoiceId} className="invoice-row">
                <div className="invoice-main">
                  <strong>{fmtAmount(p.amount)} tUSD8</strong>
                  <span className="muted small">
                    Paid by {shortAddress(p.payer)} · invoice {shortAddress(p.invoiceId)} · block{" "}
                    {p.blockNumber.toString()}
                  </span>
                </div>
                {txUrl(network, p.txHash) ? (
                  <a className="btn btn-sm btn-ghost" href={txUrl(network, p.txHash)} target="_blank" rel="noreferrer">
                    Explorer <Icon name="external" size={13} />
                  </a>
                ) : (
                  <span className="mono small">{shortAddress(p.txHash)}</span>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

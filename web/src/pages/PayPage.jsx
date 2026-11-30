import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { CopPanel } from "../components/CopPanel.jsx";
import { QrCode } from "../components/QrCode.jsx";
import { useToast } from "../components/Toast.jsx";
import { fetchInvoice, fetchPayeeName, payGasless, payStandard, tokenBalance } from "../lib/contracts.js";
import { fmtAmount, fmtDate, fmtDateTime, friendlyError, invoiceStatusLabel, shortAddress } from "../lib/format.js";
import { txUrl } from "../lib/chain.js";

export function PayPage({ network, wallet, invoiceId, config }) {
  const { publicClient, walletClient, address } = wallet;
  const toast = useToast();
  const { contracts } = network;

  const [invoice, setInvoice] = useState(null);
  const [payee, setPayee] = useState({ name: "", registered: false });
  const [balance, setBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!contracts.invoices) return; // config.json not loaded yet — wait for real addresses
    setLoading(true);
    setError("");
    try {
      const inv = await fetchInvoice(publicClient, contracts.invoices, invoiceId);
      if (!inv.merchant || inv.merchant === "0x0000000000000000000000000000000000000000") {
        setError("This invoice does not exist on this network. Check the link and the selected network.");
        setInvoice(null);
        return;
      }
      setInvoice(inv);
      const p = await fetchPayeeName(publicClient, contracts.registry, inv.merchant);
      setPayee(p);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, [publicClient, contracts, invoiceId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!address) return setBalance(null);
    tokenBalance(publicClient, contracts.token, address)
      .then(setBalance)
      .catch(() => setBalance(null));
  }, [address, publicClient, contracts.token]);

  async function doPay(kind) {
    if (!walletClient) return toast.error("Connect a wallet first.");
    setBusy(kind);
    try {
      if (kind === "gasless") {
        const data = await payGasless({
          walletClient,
          publicClient,
          network,
          invoice,
          relayerUrl: config.relayerUrl,
        });
        setReceipt({ txHash: data.txHash, mode: "Gasless (relayer paid the gas)" });
        toast.ok("Payment submitted by the relayer.");
      } else {
        const { hashes } = await payStandard({ walletClient, publicClient, network, invoice });
        setReceipt({ txHash: hashes[hashes.length - 1], mode: "Standard (you paid the gas)" });
        toast.ok("Invoice paid.");
      }
      await load();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return (
      <main className="page narrow">
        <div className="card center muted">Loading invoice…</div>
      </main>
    );
  }

  if (error || !invoice) {
    return (
      <main className="page narrow">
        <div className="notice-card">
          <Icon name="alert" size={20} />
          <div>
            <h2>Invoice not found</h2>
            <p>{error || "Nothing here."}</p>
            <a className="btn btn-ghost" href="#/">Back to dashboard</a>
          </div>
        </div>
      </main>
    );
  }

  const status = invoiceStatusLabel(invoice);
  const isOpen = invoice.status === 0;
  const insufficient = balance !== null && balance < invoice.amount;
  const restricted = invoice.payer !== "0x0000000000000000000000000000000000000000";
  const wrongPayer = restricted && address && address.toLowerCase() !== invoice.payer.toLowerCase();

  return (
    <main className="page narrow">
      <a className="back-link" href="#/">← Dashboard</a>

      <section className="card pay-card">
        <div className="pay-head">
          <div>
            <span className="muted small">Invoice</span>
            <h1 className="pay-amount">{fmtAmount(invoice.amount)} <span>tUSD8</span></h1>
            <p className="pay-desc">{invoice.description || "—"}</p>
          </div>
          <span className={`badge badge-${status.toLowerCase()}`}>{status}</span>
        </div>

        <dl className="kv">
          <div><dt>Merchant</dt><dd className="mono">{shortAddress(invoice.merchant)}</dd></div>
          <div><dt>Created</dt><dd>{fmtDate(invoice.createdAt)}</dd></div>
          <div><dt>Due</dt><dd>{invoice.dueDate ? fmtDate(invoice.dueDate) : "—"}</dd></div>
          <div><dt>Invoice ID</dt><dd className="mono">{shortAddress(invoice.id)}</dd></div>
          {invoice.status === 1 && (
            <>
              <div><dt>Paid by</dt><dd className="mono">{shortAddress(invoice.paidBy)}</dd></div>
              <div><dt>Paid at</dt><dd>{fmtDateTime(invoice.paidAt)}</dd></div>
            </>
          )}
        </dl>

        <CopPanel merchantAddress={invoice.merchant} registeredName={payee.name} isRegistered={payee.registered} />

        {isOpen && (
          <div className="pay-actions">
            {wrongPayer && (
              <p className="warn-line">
                <Icon name="alert" size={15} /> This invoice is restricted to payer {shortAddress(invoice.payer)}.
                You are connected as {shortAddress(address)}.
              </p>
            )}
            {insufficient && (
              <p className="warn-line">
                <Icon name="alert" size={15} /> Your balance ({fmtAmount(balance)} tUSD8) is below the invoice amount.
              </p>
            )}
            <div className="btn-row wrap">
              <button
                className="btn btn-primary btn-lg"
                onClick={() => doPay("gasless")}
                disabled={!address || busy !== "" || wrongPayer}
              >
                <Icon name="bolt" size={17} />
                {busy === "gasless" ? "Signing & relaying…" : "Pay gaslessly — one signature"}
              </button>
              <button
                className="btn btn-lg"
                onClick={() => doPay("standard")}
                disabled={!address || busy !== "" || wrongPayer}
              >
                <Icon name="gas" size={17} />
                {busy === "standard" ? "Paying…" : "Pay with gas (approve + pay)"}
              </button>
            </div>
            <p className="muted small">
              Gasless: you sign an EIP-3009 authorization; our relayer submits it and pays the tQDAY gas. The
              signature is bound to this invoice and amount — it cannot be reused elsewhere.
            </p>
            {!address && <p className="muted small">Connect a wallet (top right) to pay.</p>}
          </div>
        )}

        {receipt && (
          <div className="receipt-box">
            <span className="receipt-title"><Icon name="check" size={16} strokeWidth={2.4} /> Payment receipt</span>
            <dl className="kv">
              <div><dt>Mode</dt><dd>{receipt.mode}</dd></div>
              <div>
                <dt>Transaction</dt>
                <dd className="mono break">
                  {txUrl(network, receipt.txHash) ? (
                    <a href={txUrl(network, receipt.txHash)} target="_blank" rel="noreferrer">
                      {shortAddress(receipt.txHash)} <Icon name="external" size={12} />
                    </a>
                  ) : (
                    receipt.txHash
                  )}
                </dd>
              </div>
            </dl>
          </div>
        )}

        <div className="pay-qr">
          <QrCode value={window.location.href} size={120} />
          <p className="muted small">Scan to open this payment page on another device.</p>
        </div>
      </section>
    </main>
  );
}

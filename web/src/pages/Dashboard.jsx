import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { QrCode } from "../components/QrCode.jsx";
import { useToast } from "../components/Toast.jsx";
import {
  fetchMerchantInvoices,
  fetchPayeeName,
  invoicesAbi,
  registryAbi,
  tokenBalance,
} from "../lib/contracts.js";
import { fmtAmount, fmtDate, friendlyError, invoiceStatusLabel, parseAmount, shortAddress } from "../lib/format.js";

const ZERO = "0x0000000000000000000000000000000000000000";

export function Dashboard({ network, wallet, config }) {
  const { publicClient, walletClient, address } = wallet;
  const toast = useToast();
  const { contracts } = network;
  const deployed = Boolean(contracts.invoices && contracts.registry);

  const [payee, setPayee] = useState({ name: "", registered: false });
  const [balance, setBalance] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");

  // create-invoice form
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [payer, setPayer] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [created, setCreated] = useState(null);

  const refresh = useCallback(async () => {
    if (!deployed || !address) return;
    setLoading(true);
    try {
      const [p, bal, invs] = await Promise.all([
        fetchPayeeName(publicClient, contracts.registry, address),
        tokenBalance(publicClient, contracts.token, address),
        fetchMerchantInvoices(publicClient, contracts.invoices, address, network.deployBlock || 0),
      ]);
      setPayee(p);
      setBalance(bal);
      setInvoices(invs);
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, [deployed, address, publicClient, contracts, toast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const legacy = network.chainId === 44005 ? { type: "legacy" } : {};

  async function run(label, fn, okText) {
    if (!walletClient) return toast.error("Connect a wallet first.");
    setBusy(label);
    try {
      await fn();
      toast.ok(okText);
      await refresh();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy("");
    }
  }

  const doRegister = () =>
    run(
      "register",
      async () => {
        const hash = await walletClient.writeContract({
          address: contracts.registry,
          abi: registryAbi,
          functionName: "register",
          args: [nameInput.trim()],
          ...legacy,
        });
        await publicClient.waitForTransactionReceipt({ hash });
        setNameInput("");
      },
      "Business name registered on-chain.",
    );

  const doRelease = () =>
    run(
      "release",
      async () => {
        const hash = await walletClient.writeContract({
          address: contracts.registry,
          abi: registryAbi,
          functionName: "release",
          args: [],
          ...legacy,
        });
        await publicClient.waitForTransactionReceipt({ hash });
      },
      "Name released.",
    );

  const doCreate = () => {
    const amt = parseAmount(amount);
    if (amt === null || amt === 0n) return toast.error("Enter a valid amount (up to 6 decimals).");
    if (payer && !/^0x[0-9a-fA-F]{40}$/.test(payer.trim())) return toast.error("Payer must be a valid address, or empty.");
    const due = dueDate ? Math.floor(new Date(dueDate + "T23:59:59").getTime() / 1000) : 0;
    return run(
      "create",
      async () => {
        const hash = await walletClient.writeContract({
          address: contracts.invoices,
          abi: invoicesAbi,
          functionName: "createInvoice",
          args: [amt, description.trim(), due, payer.trim() || ZERO],
          ...legacy,
        });
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        // InvoiceCreated is the first log from our contract.
        const log = receipt.logs.find((l) => l.address.toLowerCase() === contracts.invoices.toLowerCase());
        const id = log?.topics?.[1];
        setCreated({ id, txHash: hash });
        setAmount("");
        setDescription("");
        setDueDate("");
        setPayer("");
      },
      "Invoice created. Share the payment link with your customer.",
    );
  };

  const doCancel = (id) =>
    run(
      "cancel" + id,
      async () => {
        const hash = await walletClient.writeContract({
          address: contracts.invoices,
          abi: invoicesAbi,
          functionName: "cancelInvoice",
          args: [id],
          ...legacy,
        });
        await publicClient.waitForTransactionReceipt({ hash });
      },
      "Invoice cancelled.",
    );

  const payLink = (id) => `${window.location.origin}${window.location.pathname}#/pay/${id}`;
  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.ok(`${what} copied.`);
    } catch {
      toast.error("Copy failed — select and copy manually.");
    }
  };

  const openInvoices = invoices.filter((i) => i.status === 0);
  const paidInvoices = invoices.filter((i) => i.status === 1);
  const totalPaid = paidInvoices.reduce((s, i) => s + i.amount, 0n);

  if (!deployed) {
    return (
      <main className="page">
        <div className="notice-card">
          <Icon name="alert" size={20} />
          <div>
            <h2>Contracts not configured for {network.name}</h2>
            <p>
              This network has no SurePay deployment yet. Run the deploy script (see README) or switch to the Local
              Demo Chain, which deploys everything automatically.
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Stablecoin invoices · Confirmation of Payee</p>
          <h1>
            Get paid in tUSD8.
            <br />
            <span className="hero-accent">Prove it&rsquo;s really you.</span>
          </h1>
          <p className="hero-sub">
            SurePay invoices carry your registered business name on-chain. Payers verify who they are paying before
            they sign — and can pay gaslessly with a single signature. No more wrong-address losses, no more
            &ldquo;did you receive it?&rdquo;
          </p>
          <div className="hero-points">
            <span><Icon name="shield" size={15} /> Payee verification built in</span>
            <span><Icon name="bolt" size={15} /> Gasless payment option</span>
            <span><Icon name="receipt" size={15} /> On-chain receipts</span>
          </div>
        </div>
        <div className="hero-stats card">
          <div className="stat">
            <span className="stat-label">Your tUSD8 balance</span>
            <strong>{balance === null ? "—" : `${fmtAmount(balance)} tUSD8`}</strong>
          </div>
          <div className="stat-row">
            <div className="stat">
              <span className="stat-label">Open invoices</span>
              <strong>{openInvoices.length}</strong>
            </div>
            <div className="stat">
              <span className="stat-label">Paid</span>
              <strong>{paidInvoices.length}</strong>
            </div>
            <div className="stat">
              <span className="stat-label">Collected</span>
              <strong>{fmtAmount(totalPaid)}</strong>
            </div>
          </div>
          {!address && <p className="muted">Connect a wallet to see your dashboard.</p>}
        </div>
      </section>

      <section className="grid-2">
        <div className="card">
          <h2 className="card-title"><Icon name="building" size={18} /> Your payee identity</h2>
          {payee.registered ? (
            <>
              <p className="muted">Payers see this verified name when they pay you:</p>
              <div className="identity-box">
                <strong>{payee.name}</strong>
                <span className="mono">{shortAddress(address)}</span>
                <span className="verified-tag"><Icon name="check" size={12} strokeWidth={2.6} /> On-chain</span>
              </div>
              <button className="btn btn-ghost" onClick={doRelease} disabled={busy === "release"}>
                {busy === "release" ? "Releasing…" : "Release name"}
              </button>
            </>
          ) : (
            <>
              <p className="muted">
                Register your business name so customers can confirm they are paying <em>you</em> — not a
                look-alike address.
              </p>
              <label className="field">
                <span>Business name</span>
                <input
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="e.g. Acme Design Studio"
                  maxLength={48}
                />
              </label>
              <button className="btn btn-primary" onClick={doRegister} disabled={!nameInput.trim() || busy === "register"}>
                {busy === "register" ? "Registering…" : "Register name"}
              </button>
            </>
          )}
        </div>

        <div className="card">
          <h2 className="card-title"><Icon name="receipt" size={18} /> Create an invoice</h2>
          <label className="field">
            <span>Amount (tUSD8)</span>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250.00" inputMode="decimal" />
          </label>
          <label className="field">
            <span>Description</span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Website redesign — milestone 1"
              maxLength={140}
            />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Due date (optional)</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </label>
            <label className="field">
              <span>Only this payer (optional)</span>
              <input value={payer} onChange={(e) => setPayer(e.target.value)} placeholder="0x…" spellCheck="false" />
            </label>
          </div>
          <button className="btn btn-primary" onClick={doCreate} disabled={busy === "create"}>
            {busy === "create" ? "Creating…" : "Create invoice"}
          </button>

          {created && (
            <div className="created-box">
              <div>
                <strong>Payment link ready</strong>
                <p className="mono break">{payLink(created.id)}</p>
                <div className="btn-row">
                  <button className="btn btn-sm" onClick={() => copy(payLink(created.id), "Payment link")}>
                    <Icon name="copy" size={14} /> Copy link
                  </button>
                  <a className="btn btn-sm btn-ghost" href={`#/pay/${created.id}`}>
                    Open pay page <Icon name="arrow" size={14} />
                  </a>
                </div>
              </div>
              <QrCode value={payLink(created.id)} size={132} />
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2 className="card-title"><Icon name="receipt" size={18} /> Your invoices</h2>
          <button className="btn btn-ghost btn-sm" onClick={refresh} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        {invoices.length === 0 ? (
          <p className="muted">No invoices yet. Create your first one above — it takes ten seconds.</p>
        ) : (
          <div className="invoice-list">
            {invoices.map((inv) => (
              <article key={inv.id} className="invoice-row">
                <div className="invoice-main">
                  <strong>{fmtAmount(inv.amount)} tUSD8</strong>
                  <span className="invoice-desc">{inv.description || "—"}</span>
                  <span className="muted small">
                    Created {fmtDate(inv.createdAt)}
                    {inv.dueDate ? ` · Due ${fmtDate(inv.dueDate)}` : ""}
                    {inv.status === 1 ? ` · Paid by ${shortAddress(inv.paidBy)}` : ""}
                  </span>
                </div>
                <span className={`badge badge-${invoiceStatusLabel(inv).toLowerCase()}`}>{invoiceStatusLabel(inv)}</span>
                <div className="invoice-actions">
                  <button className="btn btn-sm btn-ghost" onClick={() => copy(payLink(inv.id), "Payment link")} title="Copy payment link">
                    <Icon name="link" size={14} />
                  </button>
                  <a className="btn btn-sm btn-ghost" href={`#/pay/${inv.id}`} title="Open pay page">
                    <Icon name="external" size={14} />
                  </a>
                  {inv.status === 0 && (
                    <button
                      className="btn btn-sm btn-danger-ghost"
                      onClick={() => doCancel(inv.id)}
                      disabled={busy === "cancel" + inv.id}
                      title="Cancel invoice"
                    >
                      <Icon name="x" size={14} />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

import { Logo, Icon } from "./Icons.jsx";
import { shortAddress } from "../lib/format.js";

export function Header({ networkKey, onNetworkChange, wallet }) {
  const { address, mode, setMode, demoAccounts, demoIndex, setDemoIndex, connectInjected, connecting, isDemoChain } =
    wallet;

  return (
    <header className="header">
      <div className="header-inner">
        <a className="brand" href="#/">
          <Logo />
          <span className="brand-text">
            SurePay
            <small>payee-verified invoices</small>
          </span>
        </a>

        <nav className="header-nav">
          <a href="#/">Dashboard</a>
          <a href="#/activity">Activity</a>
          <a href="#/how">How it works</a>
        </nav>

        <div className="header-actions">
          <label className="net-select" title="Network">
            <span className="net-dot" />
            <select value={networkKey} onChange={(e) => onNetworkChange(e.target.value)} aria-label="Network">
              <option value="aevum">Aevum Testnet</option>
              <option value="demo">Local Demo Chain</option>
            </select>
          </label>

          {isDemoChain && mode === "demo" ? (
            <label className="demo-select" title="Demo account (local chain only)">
              <Icon name="wallet" size={15} />
              <select
                value={demoIndex}
                onChange={(e) => setDemoIndex(Number(e.target.value))}
                aria-label="Demo account"
              >
                {demoAccounts.map((a, i) => (
                  <option key={a.address} value={i}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {address ? (
            <div className="addr-chip" title={address}>
              <span className="addr-dot" />
              {shortAddress(address)}
              {mode === "demo" ? <em>demo</em> : null}
            </div>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={connectInjected} disabled={connecting}>
              <Icon name="wallet" size={15} />
              {connecting ? "Connecting…" : "Connect wallet"}
            </button>
          )}

          {isDemoChain ? (
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => (mode === "demo" ? connectInjected() : setMode("demo"))}
              title={mode === "demo" ? "Use a browser wallet instead" : "Use built-in demo accounts"}
            >
              {mode === "demo" ? "Use MetaMask" : "Use demo accounts"}
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}

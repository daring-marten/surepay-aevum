import { useEffect, useState } from "react";
import { Header } from "./components/Header.jsx";
import { ToastProvider } from "./components/Toast.jsx";
import { Dashboard } from "./pages/Dashboard.jsx";
import { PayPage } from "./pages/PayPage.jsx";
import { ActivityPage } from "./pages/ActivityPage.jsx";
import { HowPage } from "./pages/HowPage.jsx";
import { loadConfig, NETWORKS } from "./lib/chain.js";
import { useWallet } from "./lib/wallet.js";

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash || "#/");
  useEffect(() => {
    const onChange = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

export default function App() {
  const [config, setConfig] = useState(null);
  const [networkKey, setNetworkKey] = useState(() => localStorage.getItem("surepay-network") || "aevum");
  const hash = useHashRoute();

  useEffect(() => {
    loadConfig().then((cfg) => {
      setConfig(cfg);
      // If the demo chain is configured but Aevum is not, start on the demo chain.
      const saved = localStorage.getItem("surepay-network");
      if (!saved && cfg.networks.demo.contracts.invoices && !cfg.networks.aevum.contracts.invoices) {
        setNetworkKey("demo");
      }
    });
  }, []);

  useEffect(() => {
    localStorage.setItem("surepay-network", networkKey);
  }, [networkKey]);

  const networks = config?.networks || NETWORKS;
  const network = networks[networkKey] || NETWORKS.aevum;
  const wallet = useWallet(network);

  let page;
  const payMatch = hash.match(/^#\/pay\/(0x[0-9a-fA-F]{64})$/);
  if (payMatch) {
    page = <PayPage network={network} wallet={wallet} invoiceId={payMatch[1]} config={config || { relayerUrl: "/api/relay" }} />;
  } else if (hash.startsWith("#/activity")) {
    page = <ActivityPage network={network} wallet={wallet} />;
  } else if (hash.startsWith("#/how")) {
    page = <HowPage />;
  } else {
    page = <Dashboard network={network} wallet={wallet} config={config} />;
  }

  return (
    <ToastProvider>
      <Header networkKey={networkKey} onNetworkChange={setNetworkKey} wallet={wallet} />
      {wallet.error && (
        <div className="banner-error" role="alert">
          {wallet.error}
          <button onClick={() => wallet.setError("")} aria-label="Dismiss">×</button>
        </div>
      )}
      {page}
      <footer className="footer">
        <span>SurePay · Aevum Builder Challenge #1 · Testnet only — tUSD8 has no real-world value.</span>
        <span className="footer-links">
          <a href="#/how">How it works</a>
          <a href="#/activity">Activity</a>
        </span>
      </footer>
    </ToastProvider>
  );
}

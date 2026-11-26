import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPublicClient, createWalletClient, custom, defineChain, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export function chainOf(network) {
  return defineChain({
    id: network.chainId,
    name: network.name,
    nativeCurrency: { name: network.nativeSymbol, symbol: network.nativeSymbol, decimals: 18 },
    rpcUrls: { default: { http: [network.rpcUrl] } },
    blockExplorers: network.explorerUrl
      ? { default: { name: "Explorer", url: network.explorerUrl } }
      : undefined,
  });
}

/**
 * Wallet state for one network. Two modes:
 *  - "injected": MetaMask / any EIP-1193 wallet (real usage, both networks)
 *  - "demo":     built-in anvil demo accounts (local demo chain only)
 */
export function useWallet(network) {
  const [mode, setMode] = useState(network.demoAccounts ? "demo" : "injected");
  const [demoIndex, setDemoIndex] = useState(0);
  const [injectedAddress, setInjectedAddress] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const chain = useMemo(() => chainOf(network), [network]);

  const publicClient = useMemo(
    () => createPublicClient({ chain, transport: http(network.rpcUrl) }),
    [chain, network.rpcUrl],
  );

  const demoAccount = useMemo(() => {
    if (!network.demoAccounts?.length) return null;
    return privateKeyToAccount(network.demoAccounts[demoIndex].privateKey);
  }, [network, demoIndex]);

  const account = mode === "demo" ? demoAccount : injectedAddress ? { address: injectedAddress } : null;

  const walletClient = useMemo(() => {
    if (mode === "demo" && demoAccount) {
      return createWalletClient({ account: demoAccount, chain, transport: http(network.rpcUrl) });
    }
    if (mode === "injected" && typeof window !== "undefined" && window.ethereum) {
      return createWalletClient({ chain, transport: custom(window.ethereum) });
    }
    return null;
  }, [mode, demoAccount, chain, network.rpcUrl]);

  const connectInjected = useCallback(async () => {
    setError("");
    if (typeof window === "undefined" || !window.ethereum) {
      setError("No browser wallet found. Install MetaMask, or use a demo account on the local chain.");
      return;
    }
    setConnecting(true);
    try {
      const wc = createWalletClient({ chain, transport: custom(window.ethereum) });
      const [addr] = await wc.requestAddresses();
      // Make sure the wallet is on the right chain (adds it if unknown).
      try {
        await wc.switchChain({ id: network.chainId });
      } catch {
        await wc.addChain({ chain });
        await wc.switchChain({ id: network.chainId });
      }
      setInjectedAddress(addr);
      setMode("injected");
    } catch (e) {
      setError(e?.shortMessage || e?.message || "Could not connect wallet.");
    } finally {
      setConnecting(false);
    }
  }, [chain, network.chainId]);

  // Keep injected address in sync with wallet account changes.
  const ethRef = useRef(typeof window !== "undefined" ? window.ethereum : null);
  useEffect(() => {
    const eth = ethRef.current;
    if (!eth?.on) return;
    const onAccounts = (accs) => setInjectedAddress(accs?.[0] || null);
    eth.on("accountsChanged", onAccounts);
    return () => eth.removeListener?.("accountsChanged", onAccounts);
  }, []);

  return {
    chain,
    publicClient,
    walletClient,
    account,
    address: account?.address || null,
    mode,
    setMode,
    demoIndex,
    setDemoIndex,
    demoAccounts: network.demoAccounts,
    connectInjected,
    connecting,
    error,
    setError,
    isDemoChain: Boolean(network.demoAccounts),
  };
}

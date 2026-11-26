import { formatUnits, parseUnits } from "viem";

export const TOKEN_DECIMALS = 6;

export function fmtAmount(raw) {
  const s = formatUnits(BigInt(raw), TOKEN_DECIMALS);
  const [whole, frac = ""] = s.split(".");
  const wholeFmt = Number(whole).toLocaleString("en-US");
  const fracTrim = frac.replace(/0+$/, "");
  return fracTrim ? `${wholeFmt}.${fracTrim}` : wholeFmt;
}

export function parseAmount(input) {
  const clean = String(input).replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,6})?$/.test(clean)) return null;
  try {
    return parseUnits(clean, TOKEN_DECIMALS);
  } catch {
    return null;
  }
}

export function shortAddress(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function fmtDate(unixSeconds) {
  if (!unixSeconds) return "—";
  const d = new Date(Number(unixSeconds) * 1000);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtDateTime(unixSeconds) {
  if (!unixSeconds) return "—";
  const d = new Date(Number(unixSeconds) * 1000);
  return (
    d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) +
    ", " +
    d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  );
}

export function invoiceStatusLabel(inv) {
  if (inv.status === 1) return "Paid";
  if (inv.status === 2) return "Cancelled";
  if (inv.dueDate && Number(inv.dueDate) < Math.floor(Date.now() / 1000)) return "Overdue";
  return "Open";
}

/** Turn contract/wallet errors into plain language. */
export function friendlyError(err) {
  const msg = err?.shortMessage || err?.message || String(err);
  const rules = [
    [/user rejected|denied transaction/i, "You declined the request in your wallet."],
    [/insufficient funds/i, "Not enough balance to cover this payment (check tUSD8 and gas)."],
    [/InsufficientBalance/i, "Not enough tUSD8 balance for this payment."],
    [/InsufficientAllowance/i, "Token approval is missing or too low."],
    [/InvoiceNotOpen/i, "This invoice is no longer open (already paid or cancelled)."],
    [/InvoiceNotFound/i, "This invoice does not exist on this network."],
    [/WrongPayer/i, "This invoice can only be paid by a specific payer address."],
    [/NotMerchant/i, "Only the merchant who created the invoice can do that."],
    [/NameTaken/i, "That business name is already registered."],
    [/AlreadyRegistered/i, "This address already has a registered name. Release it first."],
    [/InvalidName/i, "Names must be 3–48 characters: letters, digits, spaces, . & ' - only."],
    [/AuthorizationExpired/i, "The payment signature has expired. Please sign again."],
    [/AuthorizationAlreadyUsed/i, "This payment signature was already used."],
    [/InvalidSignature/i, "The payment signature is not valid for this invoice."],
    [/chain.*mismatch|does not match/i, "Your wallet is on a different network. Switch networks and try again."],
  ];
  for (const [re, text] of rules) if (re.test(msg)) return text;
  return msg.length > 180 ? msg.slice(0, 180) + "…" : msg;
}

// Confirmation-of-Payee name matching (off-chain UX layer).
// The on-chain registry stores one canonical name per address; this module
// classifies what a payer typed against that name, mirroring the UK banking
// CoP outcomes: match / close match / no match / not registered.

export function normalizeName(name) {
  return (name || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.]+$/, "");
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/**
 * @param {string} expected  name the payer believes they are paying (may be "")
 * @param {string} registered name from the on-chain registry ("" if none)
 * @returns {{verdict: "match"|"close"|"mismatch"|"unregistered"|"unchecked", detail: string}}
 */
export function checkName(expected, registered) {
  const reg = normalizeName(registered);
  if (!reg) {
    return {
      verdict: "unregistered",
      detail: "This address has not registered a business name. Double-check the address with the payee before paying.",
    };
  }
  const exp = normalizeName(expected);
  if (!exp) {
    return {
      verdict: "unchecked",
      detail: `Registered payee: ${registered}. Type the name you expect to verify it.`,
    };
  }
  if (exp === reg) {
    return { verdict: "match", detail: "The name matches the registered payee exactly." };
  }
  const dist = levenshtein(exp, reg);
  const closeThreshold = Math.max(1, Math.floor(reg.length / 6));
  if (dist <= closeThreshold || reg.startsWith(exp) || exp.startsWith(reg)) {
    return {
      verdict: "close",
      detail: `Close match — the registered name is "${registered}". Check the spelling before you pay.`,
    };
  }
  return {
    verdict: "mismatch",
    detail: `No match — this address is registered to "${registered}", not "${expected}". Do not pay unless you are sure.`,
  };
}

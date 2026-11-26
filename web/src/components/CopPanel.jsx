import { useMemo, useState } from "react";
import { Icon } from "./Icons.jsx";
import { checkName } from "../lib/cop.js";
import { shortAddress } from "../lib/format.js";

/**
 * Confirmation-of-Payee panel: shows who the destination address is
 * registered to, and checks a payer-typed expected name against it.
 */
export function CopPanel({ merchantAddress, registeredName, isRegistered, compact = false }) {
  const [expected, setExpected] = useState("");
  const result = useMemo(
    () => checkName(expected, isRegistered ? registeredName : ""),
    [expected, registeredName, isRegistered],
  );

  const tone =
    result.verdict === "match"
      ? "ok"
      : result.verdict === "close"
        ? "warn"
        : result.verdict === "mismatch"
          ? "bad"
          : "neutral";

  return (
    <section className={`cop cop-${tone}`} aria-label="Confirmation of Payee">
      <div className="cop-head">
        <span className="cop-badge">
          <Icon name="shield" size={16} />
          Confirmation of Payee
        </span>
        {isRegistered ? (
          <span className="cop-verified">
            <Icon name="check" size={13} strokeWidth={2.4} /> Registered payee
          </span>
        ) : (
          <span className="cop-unverified">
            <Icon name="alert" size={13} /> Not registered
          </span>
        )}
      </div>

      <div className="cop-who">
        <span className="cop-label">You are paying</span>
        <strong className="cop-name">{isRegistered ? registeredName : "Unregistered address"}</strong>
        <span className="cop-addr mono" title={merchantAddress}>
          {shortAddress(merchantAddress)}
        </span>
      </div>

      {!compact && (
        <>
          <label className="field">
            <span>Who do you expect to pay? (type the business name)</span>
            <input
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
              placeholder="e.g. Acme Design Studio"
              autoComplete="off"
              spellCheck="false"
            />
          </label>
          <p className={`cop-verdict verdict-${tone}`} role="status">
            <Icon name={tone === "ok" ? "check" : tone === "neutral" ? "search" : "alert"} size={15} />
            {result.detail}
          </p>
        </>
      )}
    </section>
  );
}

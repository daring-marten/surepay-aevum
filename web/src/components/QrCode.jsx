import { useEffect, useRef } from "react";
import QRCode from "qrcode";

/** Renders a QR code for a payment link onto a canvas. */
export function QrCode({ value, size = 168 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    QRCode.toCanvas(ref.current, value, {
      width: size,
      margin: 1,
      color: { dark: "#14201B", light: "#FFFFFF" },
    }).catch(() => {});
  }, [value, size]);
  return <canvas ref={ref} width={size} height={size} className="qr-canvas" aria-label="Payment link QR code" />;
}

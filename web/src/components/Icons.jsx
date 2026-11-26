// Inline SVG icons (stroke style, currentColor). No emoji icons anywhere.

const P = {
  shield:
    "M12 3l7 2.6v5.2c0 4.4-3 7.7-7 9.7-4-2-7-5.3-7-9.7V5.6L12 3z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  alert: "M12 4L2.8 20h18.4L12 4zM12 10v4.5M12 17.2v.3",
  copy: "M9 9h10v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
  external: "M14 4h6v6M20 4L11 13M9 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3",
  wallet: "M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2M3 7v10a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2zm13.5 7.5h.01",
  receipt: "M6 3h12v18l-2-1.4L14 21l-2-1.4L10 21l-2-1.4L6 21V3zM9 8h6M9 12h6",
  bolt: "M13 2L4.5 13.5H11L9.5 22 19 10h-6.5L13 2z",
  building: "M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h3a1 1 0 0 1 1 1v11M2 21h20M8 7h2m-2 4h2m-2 4h2m4-8h2m-2 4h2m-2 4h2",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z",
  arrow: "M4 12h15m-6-6l6 6-6 6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2",
  x: "M6 6l12 12M18 6L6 18",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  link: "M10 14a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 10a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7",
  gas: "M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h14M15 9h2.5A1.5 1.5 0 0 1 19 10.5v6a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L19 5M7.5 7h5v4h-5z",
};

export function Icon({ name, size = 18, strokeWidth = 1.8, className = "" }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={P[name] || ""} />
    </svg>
  );
}

export function Logo({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#0B6B4F" />
      <path
        d="M32 12l16 6v12c0 10-6.8 17.4-16 22-9.2-4.6-16-12-16-22V18l16-6z"
        fill="none"
        stroke="#F7F5F0"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M24 32.5l5.5 5.5L40 27"
        fill="none"
        stroke="#E8A33D"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

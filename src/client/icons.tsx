/** Line icons drawn the same on every phone (same style as the other TMY apps). Decorative: the text next to them carries the meaning. */
const PATHS = {
  home: <path d="M3 11l9-7 9 7M5 9.5V20h5v-6h4v6h5V9.5" />,
  progres: <path d="M3 20h18M4 15l4-4 4 3 5-8 3 3" />,
  carnet: (
    <>
      <path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <path d="M9 3v18M12 8h4M12 12h4" />
    </>
  ),
  souplesse: (
    <>
      <circle cx="12" cy="4.5" r="2" />
      <path d="M4 8l8 2 8-2M12 10v5M12 15l-4 6M12 15l4 6" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  cloudOff: <path d="M3 3l18 18M8 7.5A5.5 5.5 0 0 1 17.2 10 4 4 0 0 1 20 17.2M17 18H7a4.5 4.5 0 0 1-1.6-8.7" />,
  sync: <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" />,
  warning: <path d="M12 4l9 16H3zM12 10v4.5M12 17.2v.1" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

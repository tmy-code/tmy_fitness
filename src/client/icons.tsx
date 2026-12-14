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
  /** A gear with eight teeth (not rays, which read as a sun). */
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M10.23 4.61L10.28 2.15L13.72 2.15L13.77 4.61L15.97 5.52L17.75 3.82L20.18 6.25L18.48 8.03L19.39 10.23L21.85 10.28L21.85 13.72L19.39 13.77L18.48 15.97L20.18 17.75L17.75 20.18L15.97 18.48L13.77 19.39L13.72 21.85L10.28 21.85L10.23 19.39L8.03 18.48L6.25 20.18L3.82 17.75L5.52 15.97L4.61 13.77L2.15 13.72L2.15 10.28L4.61 10.23L5.52 8.03L3.82 6.25L6.25 3.82L8.03 5.52Z" />
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

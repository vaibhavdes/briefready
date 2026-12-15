// Small line icons, drawn for BriefReady. Used next to a word, never instead of one.

const PATHS = {
  copy: "M9 9h10v10H9z M5 15V5h10",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1 M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  print: "M7 9V4h10v5 M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2 M7 14h10v6H7z",
  chat: "M20 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4A8 8 0 1 1 20 12z",
  mail: "M4 6h16v12H4z M4 7l8 6 8-6",
  update: "M20 12a8 8 0 1 1-2.34-5.66 M20 4v5h-5",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  check: "M5 12.5l4.5 4.5L19 7",
  quote: "M5 11h4V7H5z M9 11c0 3-1.5 5-4 6 M15 11h4V7h-4z M19 11c0 3-1.5 5-4 6",
  grid: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
  flag: "M5 21V4 M5 4h12l-2.5 4 2.5 4H5",
  clash: "M12 3.5l9 16H3z M12 10v4 M12 17v.01",
  ask: "M20 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4A8 8 0 1 1 20 12z M10 9.6a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6 1 M12 15v.01",
  phone: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M11 18h2",
  sign: "M14 4.5l5.5 5.5L9 20.5H3.5V15z M12 6.5l5.5 5.5",
  mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5.5 11a6.5 6.5 0 0 0 13 0 M12 17.5V21",
  sliders: "M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 5v4 M9 15v4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${className}`}>
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The mark beside each group of the review: what kind of point it is, by shape as well as colour. */
export function StatusMark({ state }: { state: "confirmed" | "unclear" | "missing" | "excluded" }) {
  const box = "grid h-5 w-5 shrink-0 place-items-center rounded-full";
  if (state === "confirmed")
    return (
      <span aria-hidden className={`${box} bg-teal text-white`}>
        <Icon name="check" size={13} className="[stroke-width:2.6]" />
      </span>
    );
  if (state === "unclear")
    return (
      <span aria-hidden className={`${box} bg-amber text-[12px] font-bold leading-none text-amber-ink`}>
        ?
      </span>
    );
  if (state === "excluded")
    return (
      <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" className="shrink-0 text-muted">
        <circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M4.3 15.7L15.7 4.3" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" className="shrink-0 text-muted">
      <circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2.4" />
    </svg>
  );
}

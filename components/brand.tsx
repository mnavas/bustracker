/* BusTracker's drawn identity: the bus mark (same as public/favicon.svg) and a
   small line-icon set. Inline SVG so it inherits colour and stays crisp. */

/** The mark: the school bus from the favicon. */
export function BusMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="14" fill="#f6b900" />
      <g fill="#1a1403">
        <rect x="14" y="16" width="36" height="26" rx="5" />
        <rect x="18" y="20" width="12" height="9" rx="2" fill="#f6b900" />
        <rect x="34" y="20" width="12" height="9" rx="2" fill="#f6b900" />
        <rect x="16" y="44" width="6" height="6" rx="1" />
        <rect x="42" y="44" width="6" height="6" rx="1" />
        <circle cx="22" cy="50" r="5" />
        <circle cx="42" cy="50" r="5" />
      </g>
    </svg>
  );
}

export function Wordmark({ dark = true }: { dark?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <BusMark size={36} />
      <span
        className="bt-display"
        style={{ fontSize: 19, color: dark ? "var(--street-ink)" : "var(--foreground)", letterSpacing: "-0.02em" }}
      >
        Bus<span style={{ color: "var(--accent)" }}>Tracker</span>
      </span>
    </span>
  );
}

type IconName =
  | "overview" | "map" | "bus" | "driver" | "student" | "school" | "route" | "calendar"
  | "report" | "settings" | "logout" | "plus" | "check" | "pause" | "play" | "signal"
  | "clock" | "phone" | "arrow" | "home" | "pin" | "users" | "close" | "up" | "down"
  | "trash" | "search" | "lock" | "bell" | "shield" | "heart" | "monitor" | "print";

const PATHS: Record<IconName, React.ReactNode> = {
  overview: <><rect x="3" y="3" width="7.5" height="9" rx="2" /><rect x="13.5" y="3" width="7.5" height="5.5" rx="2" /><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="2" /><rect x="3" y="15" width="7.5" height="6" rx="2" /></>,
  map: <><path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z" /><path d="M9 4v14M15 6v14" /></>,
  bus: <><rect x="4" y="3.5" width="16" height="14" rx="3" /><path d="M4 10.5h16M8 17.5v2.5M16 17.5v2.5" /><circle cx="8" cy="14.2" r="1" /><circle cx="16" cy="14.2" r="1" /></>,
  driver: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2.2" /><path d="M12 14.2v6.3M9.9 11.4 4 9.5M14.1 11.4 20 9.5" /></>,
  student: <><circle cx="12" cy="7" r="3.5" /><path d="M5.5 20.5a6.5 6.5 0 0 1 13 0" /><path d="M9.5 13.5 12 17l2.5-3.5" /></>,
  school: <><path d="M3 10 12 4.5 21 10" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-5h4v5" /><path d="M12 4.5V2.5h3" /></>,
  route: <><circle cx="6" cy="18" r="2.2" /><circle cx="18" cy="6" r="2.2" /><path d="M8 18h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 14h.01M12 14h.01M16 14h.01" strokeWidth="2.6" /></>,
  report: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" /></>,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 16l-4-4 4-4M6 12h10" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  check: <><path d="m5 12.5 4.5 4.5L19 7.5" /></>,
  pause: <><rect x="6.5" y="5" width="3.5" height="14" rx="1" /><rect x="14" y="5" width="3.5" height="14" rx="1" /></>,
  play: <><path d="M7 5v14l12-7L7 5Z" /></>,
  signal: <><path d="M5 12.5a10 10 0 0 1 14 0M8 15.5a5.5 5.5 0 0 1 8 0" /><circle cx="12" cy="18.5" r="1.2" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  home: <><path d="M4 11 12 4l8 7" /><path d="M6 9.5V20h12V9.5" /><path d="M10 20v-5.5h4V20" /></>,
  pin: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></>,
  users: <><circle cx="9" cy="8" r="3.3" /><path d="M3 20a6 6 0 0 1 12 0" /><path d="M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.5a6 6 0 0 1 3 5.5" /></>,
  close: <><path d="M6 6l12 12M18 6 6 18" /></>,
  up: <><path d="m6 14 6-6 6 6" /></>,
  down: <><path d="m6 10 6 6 6-6" /></>,
  trash: <><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
  lock: <><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>,
  bell: <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5l1.5-2Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  shield: <><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  heart: <><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z" /></>,
  print: <><path d="M7 9V3.5h10V9" /><rect x="3.5" y="9" width="17" height="8" rx="2" /><path d="M7 14h10v6.5H7z" /></>,
  monitor: <><circle cx="12" cy="8" r="3.5" /><path d="M5.5 20.5a6.5 6.5 0 0 1 13 0" /><path d="M17.5 4.5 20 7l-2.5 2.5" /></>,
};

export function Icon({ name, size = 18, stroke = 1.9 }: { name: IconName; size?: number; stroke?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      style={{ flex: "none" }}
    >
      {PATHS[name]}
    </svg>
  );
}

export type { IconName };

/** Initials avatar with a stable colour per name. */
const AVATAR_TONES = [
  ["#fff1c2", "#8a6400"], ["#e2e7fb", "#3a4fc0"], ["#dcf3e7", "#13724a"],
  ["#fbe3e3", "#a83232"], ["#efe6fb", "#6b3fb8"], ["#e2f2f6", "#1d6e83"],
];
export function Avatar({ name, src, size = 38 }: { name: string; src?: string | null; size?: number }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="bt-avatar" src={src} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  }
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = AVATAR_TONES[h % AVATAR_TONES.length];
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return (
    <span className="bt-avatar" style={{ background: bg, color: fg, width: size, height: size }}>
      {initials || "?"}
    </span>
  );
}

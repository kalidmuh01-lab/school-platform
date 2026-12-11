/** Line icons (24px grid, stroke), the same set as the brand mockups. Decorative: the visible label names the action. */
export type IconName =
  | "home" | "students" | "classes" | "people" | "settings" | "import" | "export" | "yearEnd" | "signOut"
  | "school" | "plus" | "alert" | "attendance" | "grades" | "reportCards" | "check" | "more" | "timetable";

const PATHS: Record<IconName, string> = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  students: "M9 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.6 3.5 6",
  classes: "M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 21h8M12 18v3",
  people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8M19 8v6M22 11h-6",
  settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8-3.5-.1-1.3 2-1.6-2-3.4-2.4.9a8 8 0 0 0-2.2-1.3L15 3h-4l-.4 2.4a8 8 0 0 0-2.2 1.3L6 5.8 4 9.2l2 1.6L5.9 12l.1 1.3-2 1.6 2 3.4 2.4-.9c.7.6 1.4 1 2.2 1.3L11 21h4l.4-2.4c.8-.3 1.5-.7 2.2-1.3l2.4.9 2-3.4-2-1.6.1-1.2Z",
  import: "M12 3v12M7 10l5 5 5-5M4 21h16",
  export: "M12 15V3M7 8l5-5 5 5M4 21h16",
  yearEnd: "M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 9h18M8 2v4M16 2v4M12 13v5M9.5 15.5 12 13l2.5 2.5",
  attendance: "M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 9h18M8 2v4M16 2v4M8.5 15l2.5 2.5 4.5-4.5",
  grades: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  reportCards: "M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h6",
  school: "M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6M12 8.5v.01",
  plus: "M12 5v14M5 12h14",
  alert: "M12 3 2 20h20L12 3Zm0 6v5m0 3v.01",
  check: "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20M7.5 12.5l3 3 6-6",
  signOut: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10",
  timetable: "M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 10h18M3 15.5h18M9 10v11M15 10v11M8 2v4M16 2v4",
  more: "M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
};

export function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={PATHS[name]} />
    </svg>
  );
}

const MARK_D = "M990 770H830A435 435 0 0 0 395 1205A435 435 0 0 0 830 1640A435 435 0 0 0 1265 1205V298A222 217 0 0 0 1043 515V1205A213 213 0 0 1 830 1418A213 213 0 0 1 617 1205A213 213 0 0 1 830 992H990Z";
const MARK_I = "M1340 1645V826A218 324 0 0 1 1558 1150V1645Z";

/** The Darilmi mark: the letters d and i, the i-dot in sand (the light of knowledge). Decorative (the name is beside it). */
export function BrandMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 1932 1932" className={className}>
      <rect width="1932" height="1932" rx="420" fill="var(--color-primary)" />
      <path fill="#fff" d={MARK_D} />
      <path fill="#fff" d={MARK_I} />
      <circle cx="1448" cy="680" r="128" fill="var(--color-amber-300)" />
    </svg>
  );
}

/**
 * The same d and i without the tile, for dark backgrounds and small "powered by" lines.
 * The letters take the text colour (currentColor), the dot is gold. Decorative.
 */
export function BrandGlyph({ className = "size-8" }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="330 240 1290 1460" className={className}>
      <path fill="currentColor" d={MARK_D} />
      <path fill="currentColor" d={MARK_I} />
      <circle cx="1448" cy="680" r="128" fill="var(--color-gold)" />
    </svg>
  );
}

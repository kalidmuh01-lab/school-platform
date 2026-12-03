/** Small line icons (24px grid, stroke). Decorative: the visible label always names the action. */
export type IconName =
  | "home" | "students" | "classes" | "people" | "settings" | "import" | "export" | "yearEnd" | "signOut" | "school" | "plus" | "alert";

const PATHS: Record<IconName, string> = {
  home: "M3 10.5 12 3l9 7.5M5 9.5V21h5v-6h4v6h5V9.5",
  students: "M12 4 2 8.5 12 13l10-4.5L12 4Zm-6 6.3V15c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.7M22 8.5V14",
  classes: "M4 5h16v12H4zM8 21h8M12 17v4M8 9h8M8 12.5h5",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3 2.6 3 5.2",
  settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8-3.5-.1-1.3 2-1.6-2-3.4-2.4.9a8 8 0 0 0-2.2-1.3L15 3h-4l-.4 2.4a8 8 0 0 0-2.2 1.3L6 5.8 4 9.2l2 1.6L5.9 12l.1 1.3-2 1.6 2 3.4 2.4-.9c.7.6 1.4 1 2.2 1.3L11 21h4l.4-2.4c.8-.3 1.5-.7 2.2-1.3l2.4.9 2-3.4-2-1.6.1-1.2Z",
  import: "M12 3v12m0 0-4-4m4 4 4-4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  export: "M12 15V3m0 0L8 7m4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  yearEnd: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4",
  school: "M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6M12 8.5v.01",
  plus: "M12 5v14M5 12h14",
  alert: "M12 3 2 20h20L12 3Zm0 6v5m0 3v.01",
  signOut: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10",
};

export function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={PATHS[name]} />
    </svg>
  );
}

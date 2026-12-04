import type { ReactNode } from "react";
import { BrandGlyph } from "@/components/Icon";
import type { Dictionary } from "@/i18n";

/**
 * Decorative product preview on the start page: static cards with fake names, no real data.
 * Every card is hidden from screen readers (aria-hidden on the wrapper in PlatformLanding).
 */
type P = Dictionary["marketing"]["preview"];
type Tone = "green" | "clay" | "sand" | "petrol";

const TONE: Record<Tone, string> = {
  green: "bg-green-50 text-green-800",
  clay: "bg-red-50 text-red-700",
  sand: "bg-amber-50 text-amber-900",
  petrol: "bg-primary-tint text-primary",
};

/** Fake pupils from the brand mockups. */
const ROWS: { name: string; status: "present" | "absent" | "late" }[] = [
  { name: "Amina Hassan", status: "present" },
  { name: "Abdirahman Omar", status: "present" },
  { name: "Fatuma Ali", status: "absent" },
  { name: "Ayaan Warsame", status: "late" },
  { name: "Hodan Yusuf", status: "present" },
];
const STATUS_TONE = { present: "green", absent: "clay", late: "sand" } as const;

function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`rounded-full px-3 py-[5px] text-[13px] font-bold whitespace-nowrap ${TONE[tone]}`}>{children}</span>;
}

function initials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").slice(0, 2);
}

export function AttendanceCard({ p, rows, className = "" }: { p: P; rows: number; className?: string }) {
  const label = { present: p.statusPresent, absent: p.statusAbsent, late: p.statusLate };
  return (
    <div className={`rounded-3xl bg-white px-6 py-[22px] shadow-[0_24px_60px_rgb(0_0_0/0.35)] ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-[13px] font-bold text-slate-600">{p.today}</div>
          <div className="font-display text-[22px] font-black text-slate-900">{p.className}</div>
        </div>
        <span className="rounded-full bg-(--color-primary) px-3.5 py-2 text-[13px] font-extrabold whitespace-nowrap text-white">{p.allPresent}</span>
      </div>
      <div className="mb-3 flex gap-2">
        {([["27", p.present, "green"], ["2", p.absent, "clay"], ["1", p.late, "sand"]] as const).map(([n, l, tone]) => (
          <div key={l} className={`flex-1 rounded-[14px] px-3 py-2.5 ${TONE[tone]}`}>
            <div className="font-display text-2xl font-black">{n}</div>
            <div className="text-xs font-bold">{l}</div>
          </div>
        ))}
      </div>
      {ROWS.slice(0, rows).map((r) => (
        <div key={r.name} className="flex items-center justify-between border-t border-rule py-[11px]">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-primary-tint text-[13px] font-extrabold text-primary">{initials(r.name)}</span>
            <span className="text-[15px] font-bold text-slate-900">{r.name}</span>
          </div>
          <Pill tone={STATUS_TONE[r.status]}>{label[r.status]}</Pill>
        </div>
      ))}
    </div>
  );
}

function ReportCard({ p }: { p: P }) {
  const subjects: [string, string, Tone][] = [
    [p.maths, "EE", "green"],
    [p.english, "ME", "petrol"],
    [p.somali, "ME", "petrol"],
    [p.science, "AE", "sand"],
  ];
  return (
    <div className="rounded-[22px] bg-white px-5 py-[18px] shadow-[0_20px_50px_rgb(0_0_0/0.35)]">
      <div className="mb-2 flex items-center gap-2.5">
        <span className="flex size-[34px] items-center justify-center rounded-[10px] bg-primary-tint text-primary">
          <BrandGlyph className="size-5" />
        </span>
        <div>
          <div className="font-display text-base font-black text-slate-900">{p.reportTitle}</div>
          <div className="text-xs text-slate-600">Hodan Yusuf · {p.className}</div>
        </div>
      </div>
      {subjects.map(([s, level, tone]) => (
        <div key={s} className="flex items-center justify-between border-t border-rule py-2">
          <span className="text-sm font-semibold text-slate-700">{s}</span>
          <Pill tone={tone}>{level}</Pill>
        </div>
      ))}
      <div className="mt-2.5 text-[13px] font-bold text-primary">{p.download} →</div>
    </div>
  );
}

function ParentPhone({ p }: { p: P }) {
  const days: Tone[] = ["green", "green", "green", "clay", "green", "green", "green", "sand", "green", "green"];
  const solid = { green: "bg-green-800", clay: "bg-red-700", sand: "bg-amber-900", petrol: "bg-primary" };
  return (
    <div className="w-[196px] rounded-[34px] bg-[#0b1c1d] p-[9px] shadow-[0_24px_60px_rgb(0_0_0/0.45)]">
      <div className="flex flex-col gap-3 rounded-[26px] bg-paper px-4 py-5">
        <div className="text-xs font-bold text-slate-600">{p.parentOf}</div>
        <div className="font-display text-xl leading-[1.1] font-black text-slate-900">Hodan Yusuf</div>
        <div className="rounded-2xl bg-green-50 px-3.5 py-3 text-green-800">
          <div className="text-xs font-bold">{p.todayShort}</div>
          <div className="font-display text-lg font-black">{p.presentToday} ✓</div>
        </div>
        <div className="rounded-2xl bg-white px-3.5 py-3">
          <div className="text-xs font-bold text-slate-600">{p.thisTerm}</div>
          <div className="font-display text-[22px] font-black text-slate-900">96%</div>
          <div className="mt-1.5 flex gap-[3px]">
            {days.map((d, i) => <span key={i} className={`h-[18px] flex-1 rounded-[5px] ${solid[d]}`} />)}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Desktop composite: attendance and report card in a column, the parent's phone beside them. */
export function ProductPreview({ p }: { p: P }) {
  return (
    <div className="flex items-start gap-6">
      <div className="flex w-[340px] flex-col gap-6">
        <AttendanceCard p={p} rows={4} />
        <ReportCard p={p} />
      </div>
      <div className="mt-[90px]">
        <ParentPhone p={p} />
      </div>
    </div>
  );
}

/** Larger parent phone for the parents section: today, this term, results and the report card. */
export function ParentPhoneLarge({ p }: { p: P }) {
  const days: Tone[] = ["green", "green", "green", "clay", "green", "green", "green", "sand", "green", "green", "green", "green"];
  const solid = { green: "bg-green-800", clay: "bg-red-700", sand: "bg-amber-900", petrol: "bg-primary" };
  const results: [string, string, Tone][] = [[p.maths, "EE", "green"], [p.english, "ME", "petrol"], [p.science, "AE", "sand"]];
  return (
    <div className="w-full max-w-[320px] rounded-[44px] bg-[#0b1c1d] p-3 shadow-[0_30px_70px_rgb(17_41_43/0.35)]">
      <div className="flex flex-col gap-3.5 rounded-[34px] bg-paper px-5 py-7">
        <div className="text-[13px] font-bold text-slate-600">{p.parentOf}</div>
        <div className="font-display text-[26px] leading-[1.1] font-black text-slate-900">Hodan Yusuf</div>
        <div className="rounded-[18px] bg-green-50 px-4 py-3.5 text-green-800">
          <div className="text-[13px] font-bold">{p.todayShort}</div>
          <div className="font-display text-[22px] font-black">{p.presentToday} ✓</div>
        </div>
        <div className="rounded-[18px] bg-white px-4 py-3.5">
          <div className="text-[13px] font-bold text-slate-600">{p.thisTerm}</div>
          <div className="font-display text-[26px] font-black text-slate-900">96%</div>
          <div className="mt-2 flex gap-[3px]">
            {days.map((d, i) => <span key={i} className={`h-5 flex-1 rounded-[5px] ${solid[d]}`} />)}
          </div>
        </div>
        <div className="rounded-[18px] bg-white px-4 py-3">
          <div className="mb-1 text-[13px] font-bold text-slate-600">{p.results}</div>
          {results.map(([s, level, tone]) => (
            <div key={s} className="flex items-center justify-between border-t border-rule py-2 first:border-t-0">
              <span className="text-sm font-semibold text-slate-700">{s}</span>
              <Pill tone={tone}>{level}</Pill>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-[18px] bg-primary-tint px-4 py-3.5">
          <span className="text-sm font-extrabold text-primary">{p.reportTitle}</span>
          <span className="text-[13px] font-bold text-primary">PDF ↓</span>
        </div>
      </div>
    </div>
  );
}

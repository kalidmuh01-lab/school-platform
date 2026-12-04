import Link from "next/link";
import { locales, type Locale } from "@/i18n";

/** ?lang=so on the member pages (the platform domain itself is English). */
export function memberLocale(raw: string | string[] | undefined): Locale {
  return locales.find((l) => l === raw) ?? "en";
}

/** Link to the same page in the other language. */
export function LangSwitch({ path, locale }: { path: string; locale: Locale }) {
  const other = locale === "so" ? "en" : "so";
  return (
    <Link href={other === "en" ? path : `${path}?lang=so`} lang={other} className="self-end text-sm font-bold text-primary underline">
      {other === "so" ? "Soomaali" : "English"}
    </Link>
  );
}

export const card = "flex w-full flex-col gap-5 rounded-[28px] bg-white p-6 shadow-[0_24px_60px_rgb(0_0_0/0.3)] sm:p-10";
export const input = "h-12 rounded-2xl border-2 border-slate-300 bg-paper px-4 text-base text-slate-900 focus:border-primary focus:bg-white";
export const label = "flex flex-col gap-1.5 text-[15px] font-bold text-slate-900";
export const button = "min-h-14 rounded-full bg-(--color-primary) px-6 text-[17px] font-extrabold text-white hover:bg-primary-dark";

export function Alert({ kind, text }: { kind: "error" | "done"; text: string }) {
  return kind === "error"
    ? <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">{text}</p>
    : <p role="status" className="rounded-2xl bg-green-50 p-4 text-sm font-semibold text-green-900">{text}</p>;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { formatIsoDate, type DateWords } from "@/lib/date-label";

type Words = DateWords & { choose: string; clear: string };

/**
 * Date field that always reads day, month, year ("09 Dec 2026") with month names from our own
 * translations, instead of the browser's "mm/dd/yyyy". Underneath is the native date input, laid
 * over our display and made transparent: a tap opens the phone's own date picker, the form still
 * sends ISO yyyy-mm-dd under the same name, and required/min/max work as before. No library.
 */
export function DateField({ name, words, defaultValue, required, min, max, className = "", id, describedBy, clearable = true }: {
  name: string; words: Words; defaultValue?: string | null; required?: boolean; min?: string; max?: string;
  className?: string; id?: string; describedBy?: string; clearable?: boolean;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const ref = useRef<HTMLInputElement>(null);
  // The input is uncontrolled, so a date picked on a slow phone before the page script loads is
  // kept; once loaded, show whatever the input really holds.
  useEffect(() => { if (ref.current) setValue(ref.current.value); }, []);
  const shown = formatIsoDate(value, words);
  return (
    <span className={`relative flex min-h-11 min-w-0 items-center rounded-2xl border-2 border-slate-200 bg-slate-50 font-normal focus-within:border-primary focus-within:bg-white ${className}`}>
      <span aria-hidden="true" data-testid={`date-${name}`} className={`pointer-events-none flex flex-1 items-center gap-2 truncate px-4 text-base ${shown ? "text-slate-900" : "text-slate-500"}`}>
        <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-primary-dark" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
        {shown ?? words.choose}
      </span>
      <input
        id={id} aria-describedby={describedBy} type="date" name={name} required={required} min={min} max={max} defaultValue={defaultValue ?? ""} ref={ref}
        onChange={(e) => setValue(e.currentTarget.value)}
        // Open the picker on any tap or click, not only on the browser's small calendar icon. Space
        // opens it from the keyboard; Enter still submits the form as before.
        onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* not allowed here: the native input still works */ } }}
        onKeyDown={(e) => { if (e.key === " ") { e.preventDefault(); try { e.currentTarget.showPicker?.(); } catch { /* ignore */ } } }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
      {clearable && !required && value && (
        <button type="button" aria-label={words.clear} onClick={() => { if (ref.current) ref.current.value = ""; setValue(""); }}
          className="relative z-10 mr-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900">
          <span aria-hidden="true">×</span>
        </button>
      )}
    </span>
  );
}

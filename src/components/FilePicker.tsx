"use client";

import { useState } from "react";

/**
 * File field with our own button and text, so a Somali page never shows the browser's English
 * "Choose File / No file chosen". The real input stays in the label (screen readers, keyboard,
 * required, accept and form data work as before); it is only visually hidden.
 */
export function FilePicker({ label, choose, none, name, accept, required, disabled, onChange }: {
  label: string; choose: string; none: string; name: string; accept?: string; required?: boolean; disabled?: boolean;
  onChange?: () => void;
}) {
  const [file, setFile] = useState<string | null>(null);
  return (
    <label className="flex flex-col gap-1.5 text-sm font-bold">
      {label}
      <input name={name} type="file" required={required} accept={accept} disabled={disabled} className="peer sr-only"
        onChange={(e) => { setFile(e.currentTarget.files?.[0]?.name ?? null); onChange?.(); }} />
      <span className="flex min-w-0 items-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-2 font-normal peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-disabled:opacity-60">
        <span aria-hidden="true" className="inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-slate-200 bg-white px-4 text-sm font-bold text-slate-900">{choose}</span>
        <span data-testid="file-name" className={`min-w-0 truncate ${file ? "font-semibold text-slate-900" : "text-slate-600"}`}>{file ?? none}</span>
      </span>
    </label>
  );
}

"use client";

import Link from "next/link";
import { useActionState, useRef, useTransition } from "react";
import type { Dictionary } from "@/i18n";
import { STAFF_FIELDS, type StaffField } from "@/lib/import/staff";
import { staffStep, type StaffState } from "./staff-actions";

type T = Dictionary["import"];
const msg = (t: T, key?: string) => (key ? (t as Record<string, unknown>)[key.replace(/^import\./, "")] as string ?? key : "");

export function StaffForm({ t }: { t: T }) {
  const [state, run] = useActionState<StaffState, FormData>(staffStep, { step: "upload" });
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const field = "rounded border border-slate-400 p-2 text-base";
  const names: Record<StaffField, string> = { email: t.fieldEmail, role: t.fieldRole, full_name: t.fieldFullName, children: t.fieldChildren };

  // Submit without React's form reset, so the chosen file stays for the next step.
  const send = (intent: "preview" | "confirm", mapped: boolean) => {
    if (!form.current) return;
    const fd = new FormData(form.current);
    fd.set("intent", intent);
    fd.set("mapped", mapped ? "1" : "0");
    start(() => run(fd));
  };

  const stepNo = { upload: 1, map: 2, preview: 3, result: 4 }[state.step];

  return (
    <form ref={form} onSubmit={(e) => { e.preventDefault(); send("preview", false); }} className="flex flex-col gap-4">
      <p className="text-sm font-medium" aria-live="polite">{t.stepOf.replace("{n}", String(stepNo))}</p>
      {state.error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{msg(t, state.error)}</p>}

      <label className="flex flex-col gap-1 text-sm font-medium">{t.file}
        <input name="file" type="file" required accept=".csv,.xlsx" className={field}
          onChange={() => state.step !== "upload" && send("preview", false)} disabled={state.step === "result"} />
      </label>
      {state.step === "upload" && (
        <button type="submit" disabled={pending} className="rounded bg-slate-900 p-2 font-medium text-white">{t.next}</button>
      )}

      {(state.step === "map" || state.step === "preview") && state.headers && (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-lg font-semibold">{t.mapTitle}</legend>
          {STAFF_FIELDS.map((f) => (
            <label key={f} className="flex flex-col gap-1 text-sm font-medium">{names[f]}
              <select name={`map_${f}`} className={field} defaultValue={state.mapping?.[f] ?? ""}
                key={`${f}-${state.mapping?.[f] ?? ""}-${state.headers!.join("|")}`}>
                <option value="">{t.notInFile}</option>
                {state.headers!.map((h, i) => <option key={i} value={i}>{h || `#${i + 1}`}</option>)}
              </select>
            </label>
          ))}
          <button type="button" disabled={pending} onClick={() => send("preview", true)}
            className="rounded border border-slate-900 p-2 font-medium">{t.check}</button>
        </fieldset>
      )}

      {state.step === "preview" && state.preview && (
        <section className="flex flex-col gap-2" aria-labelledby="staff-preview-h">
          <h2 id="staff-preview-h" className="text-lg font-semibold">{t.previewTitle}</h2>
          <p data-testid="preview-counts">{t.previewCounts.replace("{ok}", String(state.preview.valid)).replace("{bad}", String(state.preview.errors.length))}</p>
          {state.preview.errors.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-red-800">
              {state.preview.errors.map((e) => <li key={e.row}>{t.row.replace("{n}", String(e.row))}: {msg(t, e.reason)}</li>)}
            </ul>
          )}
          {state.preview.valid > 0 && (
            <button type="button" disabled={pending} onClick={() => send("confirm", true)}
              className="rounded bg-slate-900 p-2 font-medium text-white">{t.staffConfirm.replace("{n}", String(state.preview.valid))}</button>
          )}
        </section>
      )}

      {state.step === "result" && state.result && (
        <section className="flex flex-col gap-2" aria-labelledby="staff-result-h">
          <h2 id="staff-result-h" className="text-lg font-semibold">{t.resultTitle}</h2>
          <p data-testid="result-counts">{t.staffResultCounts.replace("{invited}", String(state.result.invited))
            .replace("{already}", String(state.result.alreadyInvited)).replace("{linked}", String(state.result.linked))
            .replace("{failed}", String(state.result.failed))}</p>
          {state.result.rowErrors.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-red-800">
              {state.result.rowErrors.map((e, i) => <li key={`${e.row}-${i}`}>{t.row.replace("{n}", String(e.row))}: {msg(t, e.reason)}</li>)}
            </ul>
          )}
          <Link href="/members" className="underline">{t.toMembers}</Link>
          <Link href="/import?tab=staff" className="underline">{t.again}</Link>
        </section>
      )}
    </form>
  );
}

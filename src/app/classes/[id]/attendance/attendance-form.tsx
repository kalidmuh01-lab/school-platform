"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { saveAttendanceNow } from "../../actions";
import {
  PENDING_PREFIX, parsePending, pendingFromForm, pendingKey, pendingToForm, type PendingAttendance,
} from "@/lib/offline-attendance";

type Texts = { offlineSaved: string; offlineWaiting: string; offlineSent: string; sending: string; error: string };
type State = "idle" | "sending" | "offline" | "sent" | "error";

/**
 * The attendance form, made to survive a weak signal. Save: the marks go to the phone first,
 * then to the server. No signal: they stay on the phone and are sent by themselves when the
 * signal comes back (or the next time this page opens). Only ids and statuses are kept.
 */
export function AttendanceForm({ id, classId, day, userId, texts, children }: {
  id: string; classId: string; day: string; userId: string; texts: Texts; children: ReactNode;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  const [state, setState] = useState<State>("idle");
  const [waiting, setWaiting] = useState(0);

  const pendingKeys = useCallback(() => {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(`${PENDING_PREFIX}${userId}:`)) keys.push(k);
    }
    return keys;
  }, [userId]);

  /** Sends one record. "ok" and "error" both remove it (a refused save will not succeed later). */
  const send = useCallback(async (key: string, p: PendingAttendance): Promise<"ok" | "error" | "offline"> => {
    try {
      const res = await saveAttendanceNow(pendingToForm(p));
      localStorage.removeItem(key);
      return res.ok ? "ok" : "error";
    } catch {
      return "offline";
    }
  }, []);

  /** Sends everything waiting on this phone for this user (any class, any day). */
  const flush = useCallback(async () => {
    if (busy.current) return;
    const keys = pendingKeys();
    if (keys.length === 0) return;
    busy.current = true;
    setState("sending");
    let left = 0, failed = false, sentHere = false;
    for (const key of keys) {
      const p = parsePending(localStorage.getItem(key), userId, Date.now());
      if (!p) { localStorage.removeItem(key); continue; }
      const r = await send(key, p);
      if (r === "offline") left++;
      if (r === "error") failed = true;
      if (r === "ok" && p.classId === classId && p.date === day) sentHere = true;
    }
    busy.current = false;
    setWaiting(left);
    setState(left > 0 ? "offline" : failed ? "error" : "sent");
    if (left === 0 && sentHere) router.refresh();
  }, [pendingKeys, send, userId, classId, day, router]);

  // On open: show marks that are still waiting for this day, then try to send them.
  useEffect(() => {
    const p = parsePending(localStorage.getItem(pendingKey(userId, classId, day)), userId, Date.now());
    if (p && formRef.current) {
      for (const [sid, st] of Object.entries(p.statuses)) {
        const r = formRef.current.querySelector<HTMLInputElement>(`input[name="s_${sid}"][value="${st}"]`);
        if (r) r.checked = true;
      }
    }
    // Sent after this render, not inside the effect (flush updates state).
    const first = setTimeout(() => void flush(), 0);
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => { clearTimeout(first); window.removeEventListener("online", onOnline); };
  }, [userId, classId, day, flush]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    const p = pendingFromForm(new FormData(e.currentTarget), userId, Date.now());
    if (!p) { setState("error"); return; }
    const key = pendingKey(userId, classId, day);
    try { localStorage.setItem(key, JSON.stringify(p)); } catch { /* storage full or blocked: still try the server */ }
    busy.current = true;
    setState("sending");
    const r = await send(key, p);
    busy.current = false;
    if (r === "ok") {
      setState("idle");
      router.replace(`/classes/${classId}/attendance?date=${day}&saved=1`);
      return;
    }
    setWaiting(pendingKeys().length);
    setState(r);
  }

  return (
    <>
      <div aria-live="polite">
        {state === "sending" && <p role="status" className="rounded-2xl bg-slate-100 p-3 text-slate-700">{texts.sending}</p>}
        {state === "offline" && (
          <p role="status" className="rounded-2xl bg-amber-50 p-3 font-semibold text-amber-900">
            {texts.offlineSaved} {waiting > 1 && texts.offlineWaiting.replace("{n}", String(waiting))}
          </p>
        )}
        {state === "sent" && <p role="status" className="rounded-2xl bg-green-50 p-3 font-semibold text-green-800">{texts.offlineSent}</p>}
        {state === "error" && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-red-800">{texts.error}</p>}
      </div>
      <form ref={formRef} id={id} onSubmit={onSubmit} className="flex flex-col gap-2">
        <input type="hidden" name="classId" value={classId} />
        <input type="hidden" name="date" value={day} />
        {children}
      </form>
    </>
  );
}

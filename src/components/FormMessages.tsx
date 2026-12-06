"use client";

import { useEffect } from "react";
import type { Dictionary } from "@/i18n";

type Msgs = Dictionary["formErrors"];
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Text for a field that failed the browser's built-in checks (required, type=email, minLength...). */
export function formErrorText(f: Pick<Field, "validity" | "type"> & { minLength?: number; maxLength?: number }, m: Msgs): string {
  const v = f.validity;
  if (v.valueMissing) return f.type === "checkbox" || f.type === "radio" ? m.check : f.type.startsWith("select") ? m.choose : m.required;
  if (v.typeMismatch && f.type === "email") return m.email;
  if (v.tooShort) return m.tooShort.replace("{min}", String(f.minLength));
  if (v.tooLong) return m.tooLong.replace("{max}", String(f.maxLength));
  return m.invalid;
}

/**
 * Kayo 2026-12-06: no browser default messages ("Fill in this field" in the phone's language).
 * Catches every "invalid" event, stops the browser bubble and shows our own text (EN/SO, from the nearest lang)
 * under the field. The checks themselves (required, minLength...) stay in the HTML; the server validates too.
 * Also closes the WhatsApp "coming soon" note when you tap outside it.
 */
export function FormMessages({ en, so }: { en: Msgs; so: Msgs }) {
  useEffect(() => {
    let focused = false;
    const msgs = (el: Element) => ((el.closest("[lang]")?.getAttribute("lang") ?? "en").startsWith("so") ? so : en);
    const anchor = (f: Field) => f.closest("label") ?? f;
    const clear = (f: Field) => {
      f.removeAttribute("aria-invalid");
      const id = f.getAttribute("data-err-id");
      if (id) document.getElementById(id)?.remove();
      f.removeAttribute("data-err-id");
    };
    const onInvalid = (e: Event) => {
      const f = e.target as Field;
      if (!(f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement || f instanceof HTMLSelectElement)) return;
      e.preventDefault();
      clear(f);
      const p = document.createElement("p");
      p.id = `err-${Math.random().toString(36).slice(2, 9)}`;
      p.setAttribute("role", "alert");
      p.className = "mt-1 text-sm font-semibold text-red-700";
      p.textContent = formErrorText(f, msgs(f));
      anchor(f).insertAdjacentElement("afterend", p);
      f.setAttribute("aria-invalid", "true");
      f.setAttribute("aria-describedby", p.id);
      f.setAttribute("data-err-id", p.id);
      if (!focused) {
        focused = true;
        f.focus();
        setTimeout(() => (focused = false), 0);
      }
    };
    const onEdit = (e: Event) => {
      const f = e.target as Field;
      if (f?.getAttribute?.("data-err-id") && f.validity.valid) clear(f);
    };
    const onClick = (e: MouseEvent) => {
      const wa = document.querySelector<HTMLDetailsElement>('details[data-testid="whatsapp-button"][open]');
      if (wa && !wa.contains(e.target as Node)) wa.open = false;
    };
    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", onEdit, true);
    document.addEventListener("change", onEdit, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onEdit, true);
      document.removeEventListener("change", onEdit, true);
      document.removeEventListener("click", onClick);
    };
  }, [en, so]);
  return null;
}

"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent } from "react";
import { useFormStatus } from "react-dom";

/**
 * A form's submit button that shows it is working: a spinner, aria-busy, and further taps are
 * ignored until the answer comes (no double sends on a slow connection). Works for server-action
 * forms (useFormStatus) and for plain POST/GET forms that load a new page (the form's submit event;
 * reset when the browser shows the page again from its back/forward cache).
 *
 * The button is never `disabled`: a disabled submitter's name/value would drop out of the form data.
 */
export function SubmitButton({ children, className = "", onClick, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type">) {
  const { pending: actionPending } = useFormStatus();
  const ref = useRef<HTMLButtonElement>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const form = ref.current?.form;
    // Server actions get a "javascript:" action from React; useFormStatus covers those.
    if (!form || (form.getAttribute("action") ?? "").startsWith("javascript:")) return;
    const onSubmit = (e: SubmitEvent) => {
      // Let every handler run first: a form whose script cancels the submit stays idle.
      queueMicrotask(() => { if (!e.defaultPrevented) setLoading(true); });
    };
    const onShow = () => setLoading(false);
    form.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onShow);
    return () => {
      form.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  const pending = actionPending || loading;
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    if (pending) { e.preventDefault(); return; }
    onClick?.(e);
  };

  return (
    <button ref={ref} type="submit" aria-busy={pending || undefined} aria-disabled={pending || undefined} data-pending={pending ? "" : undefined}
      onClick={click} className={`${className} inline-flex items-center justify-center gap-2 aria-busy:cursor-progress aria-busy:opacity-80`} {...rest}>
      {pending && (
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[1.1em] shrink-0 animate-spin" fill="none" stroke="currentColor" strokeWidth={3}>
          <path strokeLinecap="round" d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      )}
      {children}
    </button>
  );
}

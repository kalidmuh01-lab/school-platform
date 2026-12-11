import type { ReactNode } from "react";
import { SubmitButton } from "@/components/SubmitButton";

/**
 * A destructive action that asks first, with no JavaScript: the summary looks like the old button,
 * and opening it shows "Are you sure?" with the real submit button (same label, in red).
 * Hidden inputs go in children.
 */
export function Confirm({ action, label, question, className, children }: {
  action: (formData: FormData) => void | Promise<void>;
  label: string;
  question: string;
  /** Classes for the summary, so it looks like the button it replaces. */
  className: string;
  children?: ReactNode;
}) {
  return (
    <details className="group/confirm">
      <summary className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden ${className}`}>{label}</summary>
      <form action={action} className="mt-2 flex flex-wrap items-center justify-end gap-2">
        {children}
        <span className="text-sm font-semibold text-slate-900">{question}</span>
        <SubmitButton className="min-h-11 rounded-full bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800">{label}</SubmitButton>
      </form>
    </details>
  );
}

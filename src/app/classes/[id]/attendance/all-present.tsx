"use client";

/** Marks every student in the attendance form as present (the teacher still saves). */
export function AllPresentButton({ label, formId }: { label: string; formId: string }) {
  return (
    <button type="button"
      onClick={() => {
        const form = document.getElementById(formId);
        form?.querySelectorAll<HTMLInputElement>('input[type="radio"][value="present"]').forEach((r) => { r.checked = true; });
      }}
      className="inline-flex min-h-11 items-center rounded-full border-2 border-slate-200 bg-white px-4 text-sm font-bold text-green-800 hover:border-slate-300">
      {label}
    </button>
  );
}

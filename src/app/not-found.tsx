import { getDictionary } from "@/i18n";

export default function NotFound() {
  const t = getDictionary("en");
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="font-display text-3xl font-black">{t.notFound.title}</h1>
      <p className="text-slate-600">{t.notFound.body}</p>
    </main>
  );
}

import { getDictionary } from "@/i18n";

export default function HomePage() {
  const t = getDictionary("en");
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="text-2xl font-semibold sm:text-3xl">{t.app.title}</h1>
      <p className="text-slate-600">{t.app.tagline}</p>
    </main>
  );
}

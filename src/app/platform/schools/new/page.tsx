import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { createSchool } from "../../actions";
import { FAILS, Notice, pick, requirePlatformPage } from "../../ui";

export default async function NewSchoolPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await requirePlatformPage();
  const c = t.platform.create;
  const error = pick((await searchParams).error, FAILS);
  const root = (process.env.PLATFORM_ROOT_DOMAIN ?? "").replace(/:\d+$/, "");
  const field = "rounded border border-slate-400 p-2 text-base";

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 sm:p-6">
      <header>
        <Link href="/platform/schools" className="text-sm underline">{t.platform.school.back}</Link>
        <h1 className="mt-2">{c.title}</h1>
        <p className="mt-1 text-slate-600">{c.intro}</p>
      </header>
      {error && <Notice kind="error" text={t.platform.fail[error]} />}

      <form action={createSchool} className="flex flex-col gap-5">
        <label className="flex flex-col gap-1 font-medium">
          {c.name}
          <input name="name" required minLength={2} maxLength={200} className={field} />
        </label>
        <label className="flex flex-col gap-1 font-medium">
          {c.slug}
          <span className="flex items-center gap-2">
            <input name="slug" pattern="[a-z0-9](-?[a-z0-9])*" maxLength={63} aria-describedby="slug-help" className={`${field} min-w-0 flex-1`} />
            <span className="shrink-0 text-slate-600">.{root}</span>
          </span>
          <span id="slug-help" className="text-sm font-normal text-slate-600">{c.slugHelp}</span>
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">{c.template}</legend>
          {(["kenya_cbc", "madrasa", "blank"] as const).map((v, i) => (
            <label key={v} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 has-[:checked]:border-slate-900">
              <input type="radio" name="template" value={v} defaultChecked={i === 0} className="mt-1" />
              <span>{c[v]}</span>
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1 font-medium">
          {c.language}
          <select name="locale" defaultValue="en" className={field}>
            <option value="en">{c.en}</option>
            <option value="so">{c.so}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 font-medium">
          {t.affiliates.createSchool.code}
          <input name="referral_code" maxLength={12} autoComplete="off" aria-describedby="referral-help" className={`${field} font-mono uppercase sm:max-w-xs`} />
          <span id="referral-help" className="text-sm font-normal text-slate-600">{t.affiliates.createSchool.codeHelp}</span>
        </label>
        <div className="flex flex-wrap gap-3">
          <SubmitButton className="rounded bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-dark">{c.submit}</SubmitButton>
          <Link href="/platform/schools" className="rounded border border-slate-300 px-5 py-2.5">{c.cancel}</Link>
        </div>
      </form>
    </main>
  );
}

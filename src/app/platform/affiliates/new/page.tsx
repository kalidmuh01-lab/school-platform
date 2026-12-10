import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { Notice, pick, requirePlatformPage } from "../../ui";
import { createAffiliate } from "../actions";
import { AffiliateFields } from "../fields";
import { AFF_FAILS, primary } from "../shared";

export default async function NewAffiliatePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await requirePlatformPage();
  const a = t.affiliates;
  const error = pick((await searchParams).error, AFF_FAILS);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-4 sm:p-6">
      <header>
        <Link href="/platform/affiliates" className="text-sm underline">{a.detail.back}</Link>
        <h1 className="mt-2">{a.form.newTitle}</h1>
        <p className="mt-1 text-slate-600">{a.form.intro}</p>
      </header>
      {error && <Notice kind="error" text={a.fail[error]} />}
      <form action={createAffiliate} className="flex flex-col gap-5">
        <AffiliateFields t={t} withStatus={false} />
        <div className="flex flex-wrap gap-3">
          <SubmitButton className={primary}>{a.form.create}</SubmitButton>
          <Link href="/platform/affiliates" className="rounded border border-slate-300 px-5 py-2.5">{a.form.cancel}</Link>
        </div>
      </form>
    </main>
  );
}

import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { BrandMark } from "@/components/Icon";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { PoweredBy } from "@/components/marketing/Brand";
import { FindSchool } from "@/components/marketing/FindSchool";
import { getDictionary } from "@/i18n";
import { rootDomain } from "@/lib/env";
import { LAST_SCHOOL_COOKIE, parseSchoolSlug, requestOrigin, schoolAddress, schoolLoginUrl } from "@/lib/find-school";
import { requestHost } from "@/lib/host";
import { tenantLocale } from "@/lib/tenant";
import { LangSwitch } from "@/components/LangSwitch";
import { getTenant } from "@/lib/tenant-server";
import { SubmitButton } from "@/components/SubmitButton";

const ERRORS = ["invalid", "no_membership", "school_suspended", "signed_out", "too_many"] as const;
type ErrorKey = (typeof ERRORS)[number];
/** ?as=... from the school's welcome page: opens the matching help item. Other values are ignored. */
const AS = ["parent", "teacher", "staff"] as const;
type As = (typeof AS)[number];

type Search = Promise<{ error?: string; as?: string }>;

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const tenant = await getTenant();
  if (tenant.kind === "unknown") notFound();
  const t = getDictionary(tenantLocale(tenant));
  const sp = await searchParams;

  if (tenant.kind === "root") {
    // Step 1 on the platform domain: find your school. The remembered school is re-validated.
    const root = rootDomain();
    const slug = parseSchoolSlug((await cookies()).get(LAST_SCHOOL_COOKIE)?.value);
    const recent = slug
      ? { address: schoolAddress(slug, root), href: schoolLoginUrl(slug, root, requestOrigin(await headers())) }
      : null;
    return <FindSchool t={t} rootDomain={root} error={sp.error === "address"} recent={recent} />;
  }

  const error = ERRORS.find((e): e is ErrorKey => e === sp.error);
  const as = AS.find((a): a is As => a === sp.as);
  const isSchool = tenant.kind === "school";
  const title = isSchool ? tenant.name : t.login.platformAdmin;
  // The address shown under the name is the host this page was opened on (display only).
  const address = requestHost(await headers());
  const initial = Array.from(title.trim())[0]?.toUpperCase() ?? "";

  const l = t.login;
  const asLine = as === "parent" ? l.asParent : as === "teacher" ? l.asTeacher : as === "staff" ? l.asStaff : null;
  const field = "h-14 rounded-2xl border-2 border-primary bg-paper px-[18px] text-[17px] font-semibold text-slate-900 focus:bg-white";
  const badge = (size: string, text: string) =>
    isSchool ? (
      <span aria-hidden="true" className={`flex shrink-0 items-center justify-center bg-(--color-primary) font-display font-black text-white ${size} ${text}`}>{initial}</span>
    ) : (
      <BrandMark className={`shrink-0 ${size.replace(/rounded-\S+/, "")}`} />
    );

  return (
    <main className="grid min-h-dvh grid-cols-1 lg:grid-cols-2">
      {/* Brand side (from lg): the school's own welcome. */}
      <section aria-hidden="true" className="hidden bg-primary-tint p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          {badge("size-12 rounded-[14px]", "text-[22px]")}
          <span className="font-display text-[22px] font-black text-slate-900">{title}</span>
        </div>
        <div className="flex flex-col gap-4">
          <p className="font-display text-[52px] leading-tight font-black text-primary-dark">{l.welcome}</p>
          <p className="max-w-[460px] text-lg text-slate-700">{isSchool ? l.taglineSchool.replace("{school}", title) : l.tagline}</p>
        </div>
        <PoweredBy label={l.poweredBy} name={t.app.title} />
      </section>

      <div className="flex flex-col items-center px-4 pt-14 pb-10 lg:justify-center lg:px-10">
        <div className="flex w-full max-w-[460px] flex-col gap-5 rounded-[28px] bg-white p-6 shadow-[0_1px_3px_rgb(0_0_0/0.06)] sm:p-9">
          <div className="flex items-center gap-3">
            {badge("size-11 rounded-xl", "text-xl")}
            <div className="min-w-0">
              <p className="font-display text-lg font-black text-slate-900">{title}</p>
              {address && <p className="truncate text-[13px] text-slate-600">{address}</p>}
            </div>
            {isSchool && <LangSwitch current={tenantLocale(tenant)} label={t.nav.language} className="ml-auto inline-flex" />}
          </div>
          <h1 className="hero-title font-display text-[32px] font-black text-slate-900">{l.title}</h1>
          {asLine && <p className="-mt-3 text-sm font-bold text-primary">{asLine}</p>}
          {error && (
            <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-800">
              {l.errors[error]}
            </p>
          )}
          <form action="/login/submit" method="post" className="flex flex-col gap-5">
            <label className="flex flex-col gap-2 text-[15px] font-bold text-slate-900">
              {l.email}
              <input name="email" type="email" autoComplete="email" required maxLength={320} className={field} />
            </label>
            <label className="flex flex-col gap-2 text-[15px] font-bold text-slate-900">
              {l.password}
              <input name="password" type="password" autoComplete="current-password" required maxLength={200} className={field} />
            </label>
            <SubmitButton className="min-h-14 rounded-full bg-(--color-primary) text-[17px] font-extrabold text-white hover:bg-primary-dark">
              {l.submit}
            </SubmitButton>
          </form>
          <a href="/login/forgot" className="-mt-1 inline-flex min-h-11 items-center self-start text-[15px] font-bold text-primary">{l.forgotLink}</a>
          <section aria-labelledby="help-h" className="flex flex-col gap-2">
            <h2 id="help-h" className="font-sans text-[15px]! font-bold text-primary">{l.help}</h2>
            <details open={as === "parent"} className="rounded-2xl bg-paper px-4 py-3">
              <summary className="cursor-pointer font-bold text-primary-dark">{l.helpParent}</summary>
              <p className="mt-2 text-sm text-slate-700">{l.helpParentText}</p>
            </details>
            <details open={as === "teacher" || as === "staff"} className="rounded-2xl bg-paper px-4 py-3">
              <summary className="cursor-pointer font-bold text-primary-dark">{l.helpStaff}</summary>
              <p className="mt-2 text-sm text-slate-700">{l.helpStaffText}</p>
            </details>
          </section>
          <LegalLinks t={t} docs={["privacy", "terms"]} />
        </div>
        <div className="mt-7 lg:hidden">
          <PoweredBy label={l.poweredBy} name={t.app.title} />
        </div>
      </div>
    </main>
  );
}

import Link from "next/link";
import { SubmitButton } from "@/components/SubmitButton";
import { pageParam, pageRange } from "@/lib/paging";
import { SLUG } from "@/lib/platform";
import { requirePlatformPage } from "../ui";

const SIZE = 50;
type Row = { id: string; created_at: string; source: string; code: string | null; message: string; school_id: string | null; schools: { name: string } | null };

export default async function ErrorLogPage({ searchParams }: { searchParams: Promise<{ school?: string; page?: string }> }) {
  const { supabase, t } = await requirePlatformPage();
  const e = t.platform.errors;
  const sp = await searchParams;
  const page = pageParam(sp.page);
  // Filter: "" = all, "platform" = no school, otherwise a school address (slug).
  const filter = sp.school === "platform" ? "platform" : sp.school && SLUG.test(sp.school) ? sp.school : "";

  let schoolId: string | null = null;
  if (filter && filter !== "platform") {
    const { data } = await supabase.from("schools").select("id").eq("slug", filter).maybeSingle();
    schoolId = data?.id ?? "00000000-0000-0000-0000-000000000000";
  }
  // RLS: only a super admin with MFA reads error_log. One extra row tells if there is an older page.
  let query = supabase.from("error_log").select("id, created_at, source, code, message, school_id, schools(name)")
    .order("created_at", { ascending: false }).order("id", { ascending: false });
  if (filter === "platform") query = query.is("school_id", null);
  if (schoolId) query = query.eq("school_id", schoolId);
  const [from, to] = pageRange(page, SIZE);
  const { data } = await query.range(from, to + 1);
  const all = (data ?? []) as unknown as Row[];
  const rows = all.slice(0, SIZE);
  const more = all.length > SIZE;
  const link = (n: number) => `/platform/errors?${new URLSearchParams({ ...(filter ? { school: filter } : {}), page: String(n) })}`;

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header>
        <h1>{e.title}</h1>
        <p className="mt-1 text-slate-600">{e.intro}</p>
      </header>
      <form className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          {e.filter}
          <input name="school" defaultValue={filter} placeholder={e.allSchools} list="error-filters" maxLength={63}
            className="rounded border border-slate-400 p-2 text-base" />
          <datalist id="error-filters"><option value="platform">{e.platform}</option></datalist>
        </label>
        <SubmitButton className="rounded border border-slate-400 bg-white px-4 py-2">{t.platform.schools.searchButton}</SubmitButton>
      </form>

      {rows.length === 0 ? <p className="text-slate-600">{e.empty}</p> : (
        <div className="overflow-x-auto">
          <table>
            <thead><tr><th>{e.when}</th><th>{e.school}</th><th>{e.source}</th><th>{e.message}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-sm">{r.created_at.slice(0, 16).replace("T", " ")}</td>
                  <td className="text-sm">{r.schools?.name ?? e.platform}</td>
                  <td className="text-sm"><code>{r.source}</code>{r.code ? <span className="text-slate-600"> {r.code}</span> : null}</td>
                  <td className="text-sm break-words">{r.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <nav className="flex items-center justify-between text-sm" aria-label={e.title}>
        {page > 0 ? <Link href={link(page - 1)} className="underline">{e.previous}</Link> : <span />}
        {more ? <Link href={link(page + 1)} className="underline">{e.next}</Link> : <span />}
      </nav>
    </main>
  );
}

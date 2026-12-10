import { redirect } from "next/navigation";
import { getDictionary } from "@/i18n";
import { cutList } from "@/lib/paging";
import { requireAccess } from "@/lib/session";
import { tenantLocale } from "@/lib/tenant";
import { createExport } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { PILL_PRIMARY_SM } from "@/components/Teaching";

const EXPORT_LIMIT = 20;

export default async function ExportPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const { supabase, tenant, roles } = await requireAccess();
  if (tenant.kind !== "school" || !roles.includes("school_admin")) redirect("/dashboard");
  const t = getDictionary(tenantLocale(tenant)).dataExport;
  const sp = await searchParams;
  const { data: exportRows } = await supabase.from("data_exports").select("id, status, created_at")
    .eq("school_id", tenant.schoolId).order("created_at", { ascending: false }).limit(EXPORT_LIMIT + 1);
  const { rows, cut } = cutList(exportRows, EXPORT_LIMIT);

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="text-sm text-slate-700">{t.intro}</p>
      {sp.done && <p role="status" className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-900">{t.done}</p>}
      {sp.error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{t.failed}</p>}
      <form action={createExport}>
        <SubmitButton className={`${PILL_PRIMARY_SM} self-start`}>{t.create}</SubmitButton>
      </form>
      <ul className="flex flex-col gap-2 text-sm" data-testid="exports">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3">
            <span>{new Date(r.created_at).toISOString().slice(0, 16).replace("T", " ")} · {t.statuses[r.status as "pending" | "ready" | "failed" | "expired"]}</span>
            {r.status === "ready" && <a href={`/export/${r.id}`} className="underline">{t.download}</a>}
          </li>
        ))}
      </ul>
      {cut && <p className="text-sm text-slate-600" data-testid="list-cut">{t.olderHidden}</p>}
    </main>
  );
}

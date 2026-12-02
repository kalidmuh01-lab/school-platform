import { NextResponse, type NextRequest } from "next/server";
import { requireAccess } from "@/lib/session";
import { UUID } from "@/lib/validate";

const notFound = () => new NextResponse("Not found", { status: 404 });

/** Download of a ready export: read with the admin's session, short-lived signed URL (60 s). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, tenant } = await requireAccess();
  const { id } = await params;
  if (tenant.kind !== "school" || !UUID.test(id)) return notFound();
  const { data: row } = await supabase.from("data_exports").select("id, file_path, status")
    .eq("id", id).eq("school_id", tenant.schoolId).maybeSingle();
  if (!row?.file_path || row.status !== "ready") return notFound();
  const { data, error } = await supabase.storage.from("exports").createSignedUrl(row.file_path, 60, { download: true });
  if (error || !data) return notFound();
  return NextResponse.redirect(data.signedUrl, { status: 303 });
}

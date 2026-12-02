import { NextResponse, type NextRequest } from "next/server";
import { requireAccess } from "@/lib/session";
import { UUID } from "@/lib/validate";

const notFound = () => new NextResponse("Not found", { status: 404 });

/**
 * Download of a published report card PDF. The card is read with the user's session (RLS),
 * and the short-lived signed URL is made with the same session, so storage policies apply too.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { supabase, tenant } = await requireAccess();
  const { id } = await params;
  if (tenant.kind !== "school" || !UUID.test(id)) return notFound();
  const { data: card } = await supabase.from("report_cards")
    .select("id, pdf_path").eq("id", id).eq("school_id", tenant.schoolId).maybeSingle();
  if (!card?.pdf_path) return notFound();
  const { data, error } = await supabase.storage.from("report-cards").createSignedUrl(card.pdf_path, 60, { download: true });
  if (error || !data) return notFound();
  await supabase.rpc("log_view", { p_table: "report_cards", p_id: card.id });
  return NextResponse.redirect(data.signedUrl, { status: 303 });
}

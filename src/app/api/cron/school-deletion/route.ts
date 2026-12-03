import { NextResponse } from "next/server";
import { cronAuthorized, runScheduledSchoolDeletion } from "@/server/privileged/school-deletion";
import { logError } from "@/lib/error-log";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Daily scheduled job (CLAUDE.md 8): deletes schools 30 days after they started leaving. */
export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const report = await runScheduledSchoolDeletion();
    if (report.failed.length) {
      // Platform level (no session): ids and counts only.
      await logError(await createClient(), "route:cron/school-deletion", Object.assign(new Error(`${report.failed.length} school(s) not purged, will retry`), { code: "partial" }));
    }
    return NextResponse.json(
      { purged: report.purged.length, failed: report.failed.length, filesRemoved: report.filesRemoved, errorLogPurged: report.errorLogPurged },
      { status: report.failed.length ? 500 : 200 },
    );
  } catch (e) {
    await logError(await createClient(), "route:cron/school-deletion", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

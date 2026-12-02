import { NextResponse } from "next/server";
import { cronAuthorized, runScheduledSchoolDeletion } from "@/server/privileged/school-deletion";

export const dynamic = "force-dynamic";

/** Daily scheduled job (CLAUDE.md 8): deletes schools 30 days after they started leaving. */
export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const report = await runScheduledSchoolDeletion();
    return NextResponse.json(
      { purged: report.purged.length, failed: report.failed.length, filesRemoved: report.filesRemoved },
      { status: report.failed.length ? 500 : 200 },
    );
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

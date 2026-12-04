import { NextResponse, type NextRequest } from "next/server";
import { toCsv } from "@/lib/csv";
import { formatMinor, formatRate, monthRange } from "@/lib/money";
import { fetchAll } from "@/lib/paging";
import { requireAccess } from "@/lib/session";

type Line = {
  id: string; payment_id: string; affiliate_id: string; school_id: string; kind: string; base_amount_minor: number;
  amount_minor: number; currency: string; rate_used: number | string; payment_date: string; status: string;
  paid_at: string | null; payout_reference: string | null;
};

const COLUMNS = [
  "payment_date", "affiliate", "referral_code", "school", "kind", "currency", "payment", "rate", "commission",
  "status", "paid_at", "payout_reference", "payment_id", "commission_id",
];

/**
 * CSV of every commission line for school payments dated in one month. Super admin only: the
 * page guard (admin host, super admin with MFA) and RLS on every table read with the user's session.
 * Amounts are written as decimal text (no floating point).
 */
export async function GET(request: NextRequest) {
  const { supabase, tenant } = await requireAccess();
  if (tenant.kind !== "admin") return new NextResponse("Not found", { status: 404 });
  const month = request.nextUrl.searchParams.get("month") ?? "";
  const range = monthRange(month);
  if (!range) return new NextResponse("Bad request", { status: 400 });

  const lines = await fetchAll<Line>((from, to) => supabase.from("affiliate_commissions")
    .select("id, payment_id, affiliate_id, school_id, kind, base_amount_minor, amount_minor, currency, rate_used, payment_date, status, paid_at, payout_reference")
    .gte("payment_date", range.from).lt("payment_date", range.to)
    .order("payment_date").order("id").range(from, to));
  if (lines.error || lines.cut) return new NextResponse("Export failed", { status: 500 });

  const names = async (table: "affiliates" | "schools", ids: string[], cols: string) => {
    const out = new Map<string, Record<string, string>>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await supabase.from(table).select(cols).in("id", ids.slice(i, i + 200));
      if (error) throw new Error(`csv ${table}: ${error.code}`);
      for (const row of (data ?? []) as unknown as Record<string, string>[]) out.set(row.id!, row);
    }
    return out;
  };
  const affiliates = await names("affiliates", [...new Set(lines.rows.map((l) => l.affiliate_id))], "id, full_name, referral_code");
  const schools = await names("schools", [...new Set(lines.rows.map((l) => l.school_id))], "id, name");
  const plain = (minor: number, currency: string) => formatMinor(minor, currency).slice(currency.length + 1).replace(/,/g, "");

  const csv = toCsv(COLUMNS, lines.rows.map((l) => ({
    payment_date: l.payment_date,
    affiliate: affiliates.get(l.affiliate_id)?.full_name ?? "",
    referral_code: affiliates.get(l.affiliate_id)?.referral_code ?? "",
    school: schools.get(l.school_id)?.name ?? "",
    kind: l.kind,
    currency: l.currency,
    payment: plain(l.base_amount_minor, l.currency),
    rate: formatRate(l.rate_used),
    commission: plain(l.amount_minor, l.currency),
    status: l.status,
    paid_at: l.paid_at ?? "",
    payout_reference: l.payout_reference ?? "",
    payment_id: l.payment_id,
    commission_id: l.id,
  })));
  return new NextResponse(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="commissions-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

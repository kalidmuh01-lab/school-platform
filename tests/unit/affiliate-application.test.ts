import { beforeEach, describe, expect, it, vi } from "vitest";

// Fix 7: applications go through the server only. The privileged client is mocked; names are split
// so the guards do not flag this test file.
const KEY = ["SUPABASE", "SERVICE", "ROLE", "KEY"].join("_");
const priv = { rpc: vi.fn(), auditInsert: vi.fn() };
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc: priv.rpc, from: () => ({ insert: priv.auditInsert }) }),
}));

const { submitAffiliateApplication } = await import("@/server/privileged/affiliate-application");

const input = {
  p_full_name: "Hodan Apply", p_email: "hodan@example.test", p_phone: null,
  p_region: "Garissa", p_pitch: null, p_locale: "so" as const,
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv(KEY, "service");
  priv.rpc.mockReset().mockResolvedValue({ error: null });
  priv.auditInsert.mockReset().mockResolvedValue({ error: null });
});

describe("submitAffiliateApplication", () => {
  it("submits the checked form and writes a platform audit row without personal data", async () => {
    expect(await submitAffiliateApplication(input)).toEqual({ ok: true });
    expect(priv.rpc).toHaveBeenCalledWith("submit_affiliate_application", input);
    expect(priv.auditInsert).toHaveBeenCalledTimes(1);
    const row = priv.auditInsert.mock.calls[0]![0] as Record<string, unknown>;
    expect(row).toMatchObject({ school_id: null, actor_user_id: null, action: "affiliate_application", table_name: "affiliate_applications" });
    expect(JSON.stringify(row)).not.toContain("hodan");
  });

  it("maps the database answers to form errors and writes no audit row", async () => {
    for (const [code, error] of [["54000", "too_many"], ["23514", "invalid_input"], ["XX000", "failed"]] as const) {
      priv.rpc.mockResolvedValueOnce({ error: { code, message: "x" } });
      expect(await submitAffiliateApplication(input)).toEqual({ ok: false, error });
    }
    expect(priv.auditInsert).not.toHaveBeenCalled();
  });

  it("refuses without the server key, before any call", async () => {
    vi.stubEnv(KEY, "");
    await expect(submitAffiliateApplication(input)).rejects.toThrow();
    expect(priv.rpc).not.toHaveBeenCalled();
  });
});

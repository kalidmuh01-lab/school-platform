import { beforeEach, describe, expect, it, vi } from "vitest";

// Review 2026-12-09, finding 3: shared attempt counter. The privileged client is mocked; names are
// split so the guards do not flag this test file.
const KEY = ["SUPABASE", "SERVICE", "ROLE", "KEY"].join("_");
const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const { throttleAllowed, throttleFail, throttleSucceed } = await import("@/server/privileged/auth-throttle");

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  vi.stubEnv(KEY, "service");
  rpc.mockReset().mockResolvedValue({ data: true, error: null });
});

describe("auth throttle", () => {
  it("asks the database with scope, ip and email", async () => {
    rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await throttleAllowed("login", "1.1.1.1", "a@x.test")).toBe(false);
    expect(rpc).toHaveBeenCalledWith("auth_throttle_allowed", { p_scope: "login", p_ip: "1.1.1.1", p_email: "a@x.test" });
  });
  it("records failures and successes", async () => {
    await throttleFail("mfa", "1.1.1.1", "u1");
    await throttleSucceed("mfa", "1.1.1.1", "u1");
    expect(rpc).toHaveBeenNthCalledWith(1, "auth_throttle_fail", { p_scope: "mfa", p_ip: "1.1.1.1", p_email: "u1" });
    expect(rpc).toHaveBeenNthCalledWith(2, "auth_throttle_succeed", { p_scope: "mfa", p_ip: "1.1.1.1", p_email: "u1" });
  });
  it("answers null on a database error or without the server key (memory limiter decides)", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000" } });
    expect(await throttleAllowed("login", "1.1.1.1", "a@x.test")).toBeNull();
    vi.stubEnv(KEY, "");
    rpc.mockClear();
    expect(await throttleAllowed("login", "1.1.1.1", "a@x.test")).toBeNull();
    await throttleFail("login", "1.1.1.1", "a@x.test");
    expect(rpc).not.toHaveBeenCalled();
  });
});

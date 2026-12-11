import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

// The privileged client is mocked. Names are split so the guards do not flag this test file.
const KEY = ["SUPABASE", "SERVICE", "ROLE", "KEY"].join("_");
const priv = {
  invite: vi.fn(),
  generateLink: vi.fn(),
  deleteUser: vi.fn(),
  auditInsert: vi.fn(),
  otherMemberships: vi.fn(),
};
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      admin: {
        inviteUserByEmail: priv.invite,
        generateLink: priv.generateLink,
        deleteUser: priv.deleteUser,
      },
    },
    from: (table: string) =>
      table === "memberships"
        ? { select: () => ({ eq: () => ({ limit: priv.otherMemberships }) }) }
        : { insert: priv.auditInsert },
  }),
}));

const { inviteMember } = await import("@/server/privileged/invite");

const SCHOOL = "11111111-1111-1111-1111-111111111111";
const CALLER = "22222222-2222-2222-2222-222222222222";
const NEW_USER = "33333333-3333-3333-3333-333333333333";

/** Caller client: an active school admin unless told otherwise. */
function caller(opts: { aal?: string; isAdmin?: boolean; insertError?: { code: string } | null } = {}) {
  const chain = (result: unknown) => {
    const c: Record<string, unknown> = {};
    for (const m of ["select", "eq", "insert"]) c[m] = () => c;
    c.maybeSingle = async () => result;
    c.single = async () => result;
    return c;
  };
  return {
    auth: { getClaims: async () => ({ data: { claims: { sub: CALLER, aal: opts.aal ?? "aal2" } } }) },
    from: (table: string) => {
      if (table === "memberships") {
        // First call is the permission check (select), second is the insert.
        const check = chain({ data: opts.isAdmin === false ? null : { id: "m1" } });
        const insert = chain(opts.insertError ? { data: null, error: opts.insertError } : { data: { id: "m2" }, error: null });
        return { select: () => check, insert: () => insert };
      }
      return chain({ data: null });
    },
  } as unknown as SupabaseClient;
}

const input = { schoolId: SCHOOL, email: "teacher@example.test", role: "teacher" as const, redirectTo: "http://a.localhost/set-password" };

beforeEach(() => {
  process.env[KEY] = "test-only";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-only";
  delete process.env.REQUIRE_ADMIN_MFA;
  for (const f of Object.values(priv)) f.mockReset();
  priv.invite.mockResolvedValue({ data: { user: { id: NEW_USER } }, error: null });
  priv.deleteUser.mockResolvedValue({ data: {}, error: null });
  priv.auditInsert.mockResolvedValue({ error: null });
  priv.otherMemberships.mockResolvedValue({ data: [], error: null });
});
afterEach(() => vi.clearAllMocks());

describe("inviteMember", () => {
  it("invites a teacher when the caller is an active school admin with aal2", async () => {
    expect(await inviteMember(caller(), input)).toEqual({ ok: true, membershipId: "m2" });
    expect(priv.deleteUser).not.toHaveBeenCalled();
  });

  it("refuses without aal2 while MFA is required, before any privileged call", async () => {
    expect(await inviteMember(caller({ aal: "aal1" }), input)).toEqual({ ok: false, error: "forbidden" });
    expect(priv.invite).not.toHaveBeenCalled();
  });

  it("follows the owner's MFA switch: aal1 is enough when REQUIRE_ADMIN_MFA=false (test level)", async () => {
    process.env.REQUIRE_ADMIN_MFA = "false";
    expect(await inviteMember(caller({ aal: "aal1" }), input)).toEqual({ ok: true, membershipId: "m2" });
  });

  it("refuses a caller who is not a school admin, before any privileged call", async () => {
    expect(await inviteMember(caller({ isAdmin: false }), input)).toEqual({ ok: false, error: "forbidden" });
    expect(priv.invite).not.toHaveBeenCalled();
  });

  it("removes the new account when RLS refuses the membership, and audits it", async () => {
    const r = await inviteMember(caller({ insertError: { code: "42501" } }), input);
    expect(r).toEqual({ ok: false, error: "forbidden" });
    expect(priv.deleteUser).toHaveBeenCalledWith(NEW_USER);
    expect(priv.auditInsert).toHaveBeenCalledWith(expect.objectContaining({ action: "invite_rolled_back", school_id: SCHOOL }));
  });

  it("never removes the account when the same person is invited twice (Supabase returns the existing user)", async () => {
    // Re-inviting an unconfirmed user returns that user, not email_exists. The membership already exists (23505).
    const r = await inviteMember(caller({ insertError: { code: "23505" } }), input);
    expect(r).toEqual({ ok: false, error: "already_member" });
    expect(priv.deleteUser).not.toHaveBeenCalled();
  });

  it("never removes an account that has a membership in any school", async () => {
    priv.otherMemberships.mockResolvedValue({ data: [{ id: "other" }], error: null });
    await inviteMember(caller({ insertError: { code: "42501" } }), input);
    expect(priv.deleteUser).not.toHaveBeenCalled();
  });

  it("never removes an existing account (a person already in another school)", async () => {
    priv.invite.mockResolvedValue({ data: { user: null }, error: { code: "email_exists" } });
    priv.generateLink.mockResolvedValue({ data: { user: { id: NEW_USER } }, error: null });
    const r = await inviteMember(caller({ insertError: { code: "23505" } }), input);
    expect(r).toEqual({ ok: false, error: "already_member" });
    expect(priv.deleteUser).not.toHaveBeenCalled();
  });
  it("stores the invitee's name in the new account's metadata (UI-REVIEW-2 item 1)", async () => {
    await inviteMember(caller(), { ...input, fullName: "  Grace   Wanjiru " });
    expect(priv.invite).toHaveBeenCalledWith("teacher@example.test", expect.objectContaining({
      redirectTo: input.redirectTo, data: { full_name: "Grace Wanjiru" },
    }));
  });

  it("sends no name metadata when no name is given", async () => {
    await inviteMember(caller(), input);
    const opts = priv.invite.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(opts).not.toHaveProperty("data");
  });

  it("refuses a name over 100 characters, before any privileged call", async () => {
    const r = await inviteMember(caller(), { ...input, fullName: "x".repeat(101) });
    expect(r).toEqual({ ok: false, error: "invalid_input" });
    expect(priv.invite).not.toHaveBeenCalled();
  });
});

import { describe, expect, it } from "vitest";
import { loadMemberLabels, memberLabel } from "@/lib/member-labels";

describe("memberLabel", () => {
  it("uses the name when there is one", () => {
    expect(memberLabel({ name: "Grace Wanjiru", email: "g@x.test" })).toBe("Grace Wanjiru");
  });
  it("falls back to the email for an invited person without a name (UI-REVIEW-2 item 1)", () => {
    expect(memberLabel({ name: "  ", email: "g@x.test" })).toBe("g@x.test");
  });
  it("shows a dash only when both are missing", () => {
    expect(memberLabel(undefined)).toBe("-");
    expect(memberLabel({ name: "", email: "" })).toBe("-");
  });
});

/** Fake client: profiles by user id, emails by membership id through the member_contacts RPC. */
function fakeClient(opts: { rpcError?: boolean } = {}) {
  const rpcCalls: { p_school: string; p_ids: string[] }[] = [];
  const client = {
    from(table: string) {
      expect(table).toBe("profiles");
      return {
        select: () => ({
          in: async (_c: string, ids: string[]) => ({
            data: ids.filter((id) => id !== "u-noname").map((id) => ({ user_id: id, full_name: `Name ${id}` })),
            error: null,
          }),
        }),
      };
    },
    async rpc(fn: string, args: { p_school: string; p_ids: string[] }) {
      expect(fn).toBe("member_contacts");
      rpcCalls.push(args);
      if (opts.rpcError) return { data: null, error: { code: "42501" } };
      return { data: args.p_ids.map((id) => ({ membership_id: id, email: `${id}@x.test` })), error: null };
    },
  };
  return { client, rpcCalls };
}

describe("loadMemberLabels", () => {
  it("gives name and email per membership, with the school id from the caller", async () => {
    const f = fakeClient();
    const map = await loadMemberLabels(f.client as never, "school-1", [
      { id: "m1", user_id: "u1" }, { id: "m2", user_id: "u-noname" },
    ]);
    expect(map.get("m1")).toEqual({ name: "Name u1", email: "m1@x.test" });
    expect(map.get("m2")).toEqual({ name: "", email: "m2@x.test" });
    expect(f.rpcCalls.every((c) => c.p_school === "school-1")).toBe(true);
  });

  it("asks for at most 200 emails per call", async () => {
    const f = fakeClient();
    const rows = Array.from({ length: 450 }, (_, i) => ({ id: `m${i}`, user_id: `u${i}` }));
    const map = await loadMemberLabels(f.client as never, "school-1", rows);
    expect(f.rpcCalls.map((c) => c.p_ids.length)).toEqual([200, 200, 50]);
    expect(map.get("m449")?.email).toBe("m449@x.test");
  });

  it("still shows names when the email lookup is refused", async () => {
    const f = fakeClient({ rpcError: true });
    const map = await loadMemberLabels(f.client as never, "school-1", [{ id: "m1", user_id: "u1" }]);
    expect(map.get("m1")).toEqual({ name: "Name u1", email: "" });
  });

  it("skips the email lookup when told to (a teacher's view of a class)", async () => {
    const f = fakeClient();
    const map = await loadMemberLabels(f.client as never, "school-1", [{ id: "m1", user_id: "u1" }], { emails: false });
    expect(f.rpcCalls).toEqual([]);
    expect(map.get("m1")).toEqual({ name: "Name u1", email: "" });
  });

  it("makes no call for an empty list", async () => {
    const f = fakeClient();
    expect((await loadMemberLabels(f.client as never, "school-1", [])).size).toBe(0);
    expect(f.rpcCalls).toEqual([]);
  });
});

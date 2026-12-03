import { describe, expect, it, vi } from "vitest";
import { cleanErrorMessage, cleanSource, errorCode, isControlFlow, logError, withErrorLog } from "@/lib/error-log";

describe("cleanErrorMessage", () => {
  it("removes emails, tokens, keys and bearer values", () => {
    const m = cleanErrorMessage(
      "failed for amina.juma@example.com with Bearer abc.def key=sk_live_1234567890abcdef token: xyz eyJhbGciOi.eyJzdWIiOi.sig password=hunter2",
    );
    expect(m).not.toMatch(/amina|example\.com|abc\.def|sk_live|xyz|eyJ|hunter2/);
    expect(m).toContain("[email]");
  });
  it("removes quoted values, constraint values and long numbers (names, phones, admission numbers)", () => {
    const m = cleanErrorMessage('duplicate key value violates unique constraint "students_pkey" Key (admission_number)=(ADM-2024-0042) phone +255 712 345 678');
    expect(m).not.toMatch(/ADM-2024-0042|712 345|students_pkey/);
    expect(m).toContain("(admission_number)=([value])");
  });
  it("drops query strings from URLs", () => {
    expect(cleanErrorMessage("fetch https://x.supabase.co/rest/v1/students?first_name=eq.Amina failed")).toBe(
      "fetch https://x.supabase.co/rest/v1/students failed",
    );
  });
  it("caps length, strips control characters, handles non-errors", () => {
    expect(cleanErrorMessage("a".repeat(1000)).length).toBe(300);
    expect(cleanErrorMessage("a\nb\tc")).toBe("a b c");
    expect(cleanErrorMessage(undefined)).toBe("unknown error");
    expect(cleanErrorMessage(new Error("boom"))).toBe("boom");
  });
});

describe("errorCode / cleanSource / isControlFlow", () => {
  it("reads a safe code only", () => {
    expect(errorCode({ code: "23505" })).toBe("23505");
    expect(errorCode({ status: 500 })).toBe("500");
    expect(errorCode({ code: "has space; drop" })).toBeNull();
    expect(errorCode(new TypeError("x"))).toBe("TypeError");
    expect(errorCode(new Error("x"))).toBeNull();
    expect(errorCode("x")).toBeNull();
  });
  it("normalises the source", () => {
    expect(cleanSource("Action:Students Save")).toBe("action:students-save");
    expect(cleanSource("")).toBe("unknown");
  });
  it("knows Next.js redirects", () => {
    expect(isControlFlow({ digest: "NEXT_REDIRECT;replace;/login;307;" })).toBe(true);
    expect(isControlFlow({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" })).toBe(true);
    expect(isControlFlow(new Error("x"))).toBe(false);
  });
});

describe("logError / withErrorLog", () => {
  it("calls log_error with cleaned fields and the session client", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    await logError({ rpc } as never, "action:import", Object.assign(new Error("bad a@b.co"), { code: "P0001" }), "s1");
    expect(rpc).toHaveBeenCalledWith("log_error", { p_source: "action:import", p_code: "P0001", p_message: "bad [email]", p_school: "s1" });
  });
  it("never throws when logging fails", async () => {
    const rpc = vi.fn(async () => {
      throw new Error("network");
    });
    await expect(logError({ rpc } as never, "x", new Error("y"))).resolves.toBeUndefined();
  });
  it("skips redirects", async () => {
    const rpc = vi.fn();
    await logError({ rpc } as never, "x", { digest: "NEXT_REDIRECT;push;/;307;" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("withErrorLog logs and rethrows the same error, returns value on success", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }));
    const err = new Error("boom");
    await expect(withErrorLog({ rpc } as never, "action:x", "s", async () => { throw err; })).rejects.toBe(err);
    expect(rpc).toHaveBeenCalledTimes(1);
    await expect(withErrorLog({ rpc } as never, "action:x", "s", async () => 7)).resolves.toBe(7);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

describe("request helpers", async () => {
  const { parseCookieHeader, toHeaders, sourceFor } = await import("@/lib/error-log-request");
  it("parses a cookie header", () => {
    expect(parseCookieHeader("a=1; sb-x-auth-token=base64%2Dabc; bad")).toEqual([
      { name: "a", value: "1" },
      { name: "sb-x-auth-token", value: "base64-abc" },
      { name: "bad", value: "" },
    ]);
    expect(parseCookieHeader(undefined)).toEqual([]);
  });
  it("builds headers and a source", () => {
    expect(toHeaders({ host: "alpha.localhost", x: ["1", "2"], y: undefined }).get("x")).toBe("1, 2");
    expect(sourceFor({ routeType: "action", routePath: "/import" })).toBe("action:/import");
  });
  it("R16: when the database refuses (signed out), writes the cleaned entry to the server log", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const rpc = vi.fn(async () => ({ data: null, error: { message: "permission denied" } }));
    await logError({ rpc } as never, "route:login", new Error("bad a@b.co"));
    expect(spy).toHaveBeenCalledWith("[error-log]", "route:login", "", "bad [email]");
    spy.mockRestore();
  });
});

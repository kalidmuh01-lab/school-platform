import { describe, expect, it } from "vitest";

// Runs in CI against the fresh local Supabase stack started by the workflow.
const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;

describe("local Supabase stack", () => {
  it("has connection settings from CI", () => {
    expect(url, "SUPABASE_URL").toBeTruthy();
    expect(anonKey, "SUPABASE_ANON_KEY").toBeTruthy();
  });

  it("auth service is healthy", async () => {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: anonKey! } });
    expect(res.status).toBe(200);
  });

  it("public sign-up is disabled (accounts by invitation only)", async () => {
    const res = await fetch(`${url}/auth/v1/signup`, {
      method: "POST",
      headers: { apikey: anonKey!, "content-type": "application/json" },
      body: JSON.stringify({ email: "nobody@example.test", password: "Fake-password-123" }),
    });
    expect(res.ok).toBe(false);
  });
});

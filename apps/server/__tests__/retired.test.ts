// What the server no longer has: the old CRM client, the enquiry route that
// fed it, and the SendByte sender. A server whose .env still carries their
// settings must not use them.

import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("AXP_CRM_URL", "https://crm.test");
  vi.stubEnv("AXP_CRM_ANON_KEY", "anon-key");
  vi.stubEnv("SENDBYTE_API_KEY", "sk_test_old");
  vi.stubEnv("SENDBYTE_FROM", "old@example.com");
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("RESEND_FROM", "");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("retired integrations", () => {
  it("has no old CRM client, SendByte sender or settings for them", async () => {
    expect(existsSync(new URL("../services/axp-crm.ts", import.meta.url))).toBe(false);
    expect(existsSync(new URL("../services/sendbyte.ts", import.meta.url))).toBe(false);
    const { env } = await import("../_core/env");
    expect(Object.keys(env).filter((name) => /^(AXP_CRM|SENDBYTE)_/.test(name))).toEqual([]);
  });

  it("no longer takes enquiries at /api/leads", async () => {
    const app = (await import("../_core/create-app")).default;
    const res = await app.fetch(
      new Request("http://localhost/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fullName: "Ada", email: "ada@example.com" })
      })
    );
    expect(res.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 502 for listings without LISTINGS_DB_URL, even with old CRM settings", async () => {
    const app = (await import("../_core/create-app")).default;
    const res = await app.fetch(new Request("http://localhost/api/properties"));
    expect(res.status).toBe(502);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not fall back to SendByte for email", async () => {
    const { isEmailConfigured } = await import("../services/resend");
    expect(isEmailConfigured()).toBe(false);
  });

  it("sends email through Resend only, also when Resend fails", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM", "AXP <noreply@example.com>");
    vi.stubEnv("RESEND_BASE_URL", "");
    const { sendEmail } = await import("../services/resend");
    const message = { to: "ada@example.com", subject: "Code", text: "1", html: "<p>1</p>", idempotencyKey: "k1" };

    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 200 }));
    await sendEmail(message);
    fetchMock.mockResolvedValueOnce(new Response('{"name":"internal_server_error"}', { status: 500 }));
    await expect(sendEmail(message)).rejects.toMatchObject({ code: "internal_server_error", status: 500 });

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "https://api.resend.com/emails",
      "https://api.resend.com/emails"
    ]);
  });
});

describe("removed scaffold endpoints", () => {
  it.each(["/api/auth/get-session", "/api/me/profile", "/api/todos"])("%s is gone", async (path) => {
    const app = (await import("../_core/create-app")).default;
    const res = await app.fetch(new Request(`http://localhost${path}`));
    expect(res.status).toBe(404);
  });
});

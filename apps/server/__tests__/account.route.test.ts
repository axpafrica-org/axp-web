// /api/account/*: website accounts moved to the customer portal.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../_core/create-app";

const fetchMock = vi.fn();

describe("website accounts have moved to the customer portal", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["POST", "/sign-up"],
    ["POST", "/sign-in"],
    ["POST", "/refresh"],
    ["GET", "/me"],
    ["POST", "/sign-out"],
    ["POST", "/resend-confirmation"]
  ])("%s %s answers 410 ACCOUNTS_MOVED and calls nothing", async (method, path) => {
    const res = await app.fetch(
      new Request(`https://www.axpafrica.com/api/account${path}`, {
        method,
        headers: { "content-type": "application/json", Authorization: "Bearer old-token" },
        body: method === "POST" ? JSON.stringify({ email: "ada@example.com", refreshToken: "old" }) : undefined
      })
    );
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, error: { code: "ACCOUNTS_MOVED" } });
    expect(body.error.message).toContain("https://app.axpafrica.com/sign-in");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

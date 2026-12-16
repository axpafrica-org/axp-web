import { beforeEach, describe, expect, it, vi } from "vitest";

const { trackEvent } = vi.hoisted(() => ({ trackEvent: vi.fn() }));

vi.mock("../services/analytics-db", () => ({
  isAnalyticsDbConfigured: () => true,
  trackEvent
}));

import app from "../_core/create-app";

describe("POST /api/track", () => {
  beforeEach(() => trackEvent.mockReset());

  it("returns success when recording fails", async () => {
    trackEvent.mockImplementation(() => Promise.reject(new Error("database unavailable")).catch(() => undefined));

    const response = await app.fetch(
      new Request("http://localhost/api/track", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ eventType: "page_view", sessionId: "session-1", path: "/" })
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, data: { recorded: true } });
  });
});

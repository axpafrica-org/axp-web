import { describe, expect, it, vi } from "vitest";
import { AnalyticsDbError, INSERT_WEBSITE_EVENT_SQL, insertWebsiteEvent } from "../services/analytics-db";

describe("insertWebsiteEvent", () => {
  it("inserts parameterized event fields without requesting a returned row", async () => {
    const query = vi.fn().mockResolvedValue({ rowCount: 1 });
    const event = {
      eventType: "click" as const,
      sessionId: "session-1",
      path: "/properties/example",
      label: "View property",
      targetSlug: "example",
      referrer: "https://axplimited.com/",
      deviceType: "desktop" as const
    };

    await insertWebsiteEvent(event, { query } as never);

    expect(query).toHaveBeenCalledWith(INSERT_WEBSITE_EVENT_SQL, [
      "click",
      "session-1",
      "/properties/example",
      "View property",
      "example",
      "https://axplimited.com/",
      "desktop",
      null
    ]);
    expect(INSERT_WEBSITE_EVENT_SQL.toLowerCase()).not.toContain("returning");
  });

  it("logs no row data in the database error", async () => {
    const query = vi.fn().mockRejectedValue({ code: "42501", message: "sensitive row detail" });

    const error = await insertWebsiteEvent(
      { eventType: "page_view", sessionId: "session-1" },
      { query } as never
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AnalyticsDbError);
    expect(error).toMatchObject({ code: "42501" });
    expect(String(error)).not.toContain("sensitive row detail");
  });
});

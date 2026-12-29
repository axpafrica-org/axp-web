import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { knowledgeItems } from "@/data/knowledge";
import { useKnowledge, useKnowledgePost } from "@/data/useKnowledge";
import { useOpportunities } from "@/data/useOpportunities";
import { Portal } from "@/pages/knowledge/sections/Portal";

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", () => ({ apiFetch }));

const answer = (body: unknown, status = 200) =>
  apiFetch.mockImplementation(async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => apiFetch.mockReset());
afterEach(() => cleanup());

describe("Knowledge Centre with no published posts", () => {
  it("keeps the built-in guides", async () => {
    answer({ ok: true, data: { posts: [], source: "unconfigured" } });
    const { result } = renderHook(() => useKnowledge());
    await act(async () => undefined);
    expect(apiFetch).toHaveBeenCalledWith("/knowledge");
    expect(result.current).toEqual({ items: knowledgeItems, source: "fallback" });
  });

  it("renders the library", async () => {
    answer({ ok: true, data: { posts: [], source: "unconfigured" } });
    render(
      <MemoryRouter>
        <Portal />
      </MemoryRouter>
    );
    await act(async () => undefined);
    const total = knowledgeItems.length;
    expect(total).toBeGreaterThan(0);
    expect(screen.getByText(`${total} of ${total} guides`)).toBeTruthy();
  });

  it("treats a missing article as empty", async () => {
    answer({ ok: true, data: { post: null, source: "unconfigured" } });
    const { result } = renderHook(() => useKnowledgePost("missing"));
    await waitFor(() => expect(result.current.status).toBe("empty"));
  });
});

describe("listings", () => {
  it("shows unavailable when the API answers 502", async () => {
    answer({ ok: false, error: { code: "LISTINGS_UNAVAILABLE", message: "x" } }, 502);
    const { result } = renderHook(() => useOpportunities());
    await waitFor(() => expect(result.current.status).toBe("unavailable"));
  });

  it("shows empty when nothing is published", async () => {
    answer({ ok: true, data: { properties: [], source: "listings" } });
    const { result } = renderHook(() => useOpportunities());
    await waitFor(() => expect(result.current.status).toBe("empty"));
  });
});

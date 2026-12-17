import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Hero } from "@/pages/home/sections/Hero";
import { ContactPage } from "@/pages/contact/Index";
import { trackClick } from "@/lib/track";

// Firing a real tracking request from a unit test would reach the network and
// put a row in the analytics database.
vi.mock("@/lib/track", () => ({
  trackClick: vi.fn(),
  trackPageView: vi.fn(),
  getSessionId: () => "test-session"
}));

afterEach(() => {
  cleanup();
  vi.mocked(trackClick).mockClear();
});

const inRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("CTA click tracking", () => {
  it("tracks both home-hero buttons", () => {
    inRouter(<Hero />);

    fireEvent.click(screen.getByRole("link", { name: /Explore opportunities/i }));
    expect(trackClick).toHaveBeenLastCalledWith("explore_opportunities_home_hero");

    fireEvent.click(screen.getByRole("link", { name: /Start your HomeReady™ journey/i }));
    expect(trackClick).toHaveBeenLastCalledWith("start_homeready_home_hero");
  });

  it("tracks the WhatsApp link on the contact page", () => {
    inRouter(<ContactPage />);

    // The footer has its own WhatsApp link; the page's is the hero button.
    const whatsapp = screen
      .getAllByRole("link", { name: /WhatsApp/i })
      .find((link) => link.classList.contains("button"));
    expect(whatsapp).toBeDefined();

    fireEvent.click(whatsapp!);
    expect(trackClick).toHaveBeenCalledWith("whatsapp_contact");
  });

  it("tracks a main navigation link with its path as targetSlug", () => {
    inRouter(<Header />);

    const nav = screen.getByRole("navigation", { name: /Primary navigation/i });
    fireEvent.click(within(nav).getByRole("link", { name: /^Who we are$/i }));
    expect(trackClick).toHaveBeenCalledWith("nav_click", "/who-we-are");
  });
});

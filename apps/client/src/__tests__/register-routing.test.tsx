import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { InterestForm } from "@/pages/opportunity-detail/sections/InterestForm";
import { Routing } from "@/pages/contact/sections/Routing";
import { RegisterShowcase } from "@/pages/register/sections/RegisterShowcase";
import { readRegisterContext } from "@/pages/register/register-context";
import { registerHref } from "@/lib/register-link";
import { PortalRedirect } from "@/components/shared/PortalRedirect";

vi.mock("@/lib/track", () => ({
  trackClick: vi.fn(),
  trackPageView: vi.fn(),
  getSessionId: () => "test-session"
}));

afterEach(() => cleanup());

describe("registerHref", () => {
  it("builds /register with from and slug", () => {
    expect(registerHref({ from: "opportunity", slug: "lagos-one" })).toBe(
      "/register?from=opportunity&slug=lagos-one"
    );
  });
});

describe("readRegisterContext", () => {
  it("reads from, slug and route for analytics and copy", () => {
    expect(readRegisterContext("?from=opportunity&slug=lagos-one")).toEqual({
      from: "opportunity",
      slug: "lagos-one",
      route: "",
      label: "opportunity"
    });
  });
});

describe("Header", () => {
  it("links Register interest to /register and Sign in to the customer portal", () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );
    const links = screen.getAllByRole("link", { name: /Register interest/i });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/register?from=header");
    const signIn = screen.getAllByRole("link", { name: /^Sign in$/i })
    expect(signIn[0].getAttribute("href")).toBe("https://app.axpafrica.com/sign-in");
    expect(screen.queryByRole("link", { name: /^Dashboard$/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Speak to an advisor/i })).toBeNull();
  });

  it("links each page once in the phone menu", () => {
    const { container } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole("button", { name: /Toggle navigation/i }));
    const menu = container.querySelector<HTMLElement>(".mobile-nav");
    if (!menu) throw new Error("phone menu did not open");
    const hrefs = within(menu)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toContain("/contact");
    expect(hrefs).toContain("/register?from=header");
  });

  it("keeps the phone menu on the page while it slides shut, then removes it", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(
        <MemoryRouter>
          <Header />
        </MemoryRouter>
      );
      const toggle = screen.getByRole("button", { name: /Toggle navigation/i });
      const state = () => container.querySelector(".mobile-nav")?.getAttribute("data-state");
      fireEvent.click(toggle);
      expect(state()).toBe("open");
      expect(toggle.getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(toggle);
      expect(state()).toBe("closing");
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(container.querySelector(".mobile-nav")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("old account addresses go to the customer portal", () => {
  // Mirrors App.tsx: /auth, /sign-in, /login, /sign-up and /dashboard hand over to the portal.
  function AccountRoutes() {
    return (
      <Routes>
        <Route path="/auth" element={<PortalRedirect to="/sign-in" />} />
        <Route path="/sign-up" element={<PortalRedirect to="/sign-up" />} />
        <Route path="/dashboard" element={<PortalRedirect to="/" />} />
      </Routes>
    );
  }

  it.each([
    ["/auth", "https://app.axpafrica.com/sign-in"],
    ["/sign-up", "https://app.axpafrica.com/sign-up"],
    ["/dashboard", "https://app.axpafrica.com/"]
  ])("%s links to %s", (path, href) => {
    // jsdom can't leave the page; the link is what a blocked redirect falls back to.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <MemoryRouter initialEntries={[path]}>
        <AccountRoutes />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: /open it here/i }).getAttribute("href")).toBe(href);
  });
});

describe("contact Routing", () => {
  it("sends home-buyer routes to /register", () => {
    render(
      <MemoryRouter initialEntries={["/contact?route=Looking%20for%20a%20Home"]}>
        <Routing />
      </MemoryRouter>
    );
    const link = screen.getByRole("link", { name: /Register interest/i });
    expect(link.getAttribute("href")).toContain("/register?");
    expect(link.getAttribute("href")).toContain("from=contact");
  });

  it("shows direct contact details for partner routes", () => {
    render(
      <MemoryRouter initialEntries={["/contact?route=A%20Property%20Developer"]}>
        <Routing />
      </MemoryRouter>
    );
    expect(screen.queryByRole("link", { name: /Register interest/i })).toBeNull();
    expect(screen.getByRole("link", { name: /info@axplimited.com/i })).toBeTruthy();
  });
});

describe("opportunity InterestForm", () => {
  it("is a CTA to /register with the opportunity slug", () => {
    render(
      <MemoryRouter initialEntries={["/opportunities/lagos-one"]}>
        <Routes>
          <Route path="/opportunities/:slug" element={<InterestForm />} />
        </Routes>
      </MemoryRouter>
    );
    const link = screen.getByRole("link", { name: /Register interest/i });
    expect(link.getAttribute("href")).toBe("/register?from=opportunity&slug=lagos-one");
  });
});

describe("RegisterShowcase context", () => {
  it("names the opportunity when provided", () => {
    render(
      <MemoryRouter>
        <RegisterShowcase from="opportunity" opportunityTitle="Harbour Residences" />
      </MemoryRouter>
    );
    expect(screen.getByText(/Harbour Residences/)).toBeTruthy();
  });
});

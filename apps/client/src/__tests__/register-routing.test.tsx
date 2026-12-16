import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Navigate, Route, Routes } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { InterestForm } from "@/pages/opportunity-detail/sections/InterestForm";
import { Routing } from "@/pages/contact/sections/Routing";
import { RegisterShowcase } from "@/pages/register/sections/RegisterShowcase";
import { readRegisterContext } from "@/pages/register/register-context";
import { registerHref } from "@/lib/register-link";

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
  it("links Register interest to /register instead of Sign in", () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );
    const links = screen.getAllByRole("link", { name: /Register interest/i });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0].getAttribute("href")).toBe("/register?from=header");
    expect(screen.queryByRole("link", { name: /^Sign in$/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Dashboard$/i })).toBeNull();
  });
});

describe("auth and dashboard redirects", () => {
  // Mirrors App.tsx: /auth and /dashboard replace-navigate to /register.
  function AuthDashboardRoutes() {
    return (
      <Routes>
        <Route path="/register" element={<div>register-page</div>} />
        <Route path="/auth" element={<Navigate to="/register" replace />} />
        <Route path="/dashboard" element={<Navigate to="/register" replace />} />
      </Routes>
    );
  }

  it("replaces /auth with /register", () => {
    render(
      <MemoryRouter initialEntries={["/auth"]}>
        <AuthDashboardRoutes />
      </MemoryRouter>
    );
    expect(screen.getByText("register-page")).toBeTruthy();
  });

  it("replaces /dashboard with /register", () => {
    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AuthDashboardRoutes />
      </MemoryRouter>
    );
    expect(screen.getByText("register-page")).toBeTruthy();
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

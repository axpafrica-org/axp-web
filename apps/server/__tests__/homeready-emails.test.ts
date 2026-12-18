import { describe, expect, it } from "vitest";
import { homeReadyCodeEmail } from "../services/homeready-emails";
import { BRAND, COMPANY, escapeHtml } from "../services/email-layout";

const base = { code: "057318", to: "ada@example.com", name: "Ada", idempotencyKey: "homeready:x:1" };

describe("HomeReady code email", () => {
  it("keeps the code at the start of the subject for autofill", () => {
    expect(homeReadyCodeEmail(base).subject).toBe("057318 is your HomeReady verification code");
  });

  it("puts the code, expiry and greeting in both versions", () => {
    const email = homeReadyCodeEmail(base);
    for (const body of [email.html, email.text]) {
      expect(body).toContain("057318");
      expect(body).toContain("10 minutes");
      expect(body).toContain("Hi Ada,");
      expect(body).toContain(COMPANY.helpEmail);
    }
    expect(email.tags).toEqual(["homeready-otp"]);
    expect(email.idempotencyKey).toBe("homeready:x:1");
  });

  it("uses the shared branded layout with a hosted logo and a hidden preheader", () => {
    const { html } = homeReadyCodeEmail(base);
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain(`src="${COMPANY.logoUrl}"`);
    expect(html).not.toContain("data:image");
    expect(html).toContain("Enter it within 10 minutes to finish signing up");
    expect(html).toContain('name="color-scheme" content="light dark"');
  });

  it("paints the navy header and gold rules so Gmail's dark mode keeps them", () => {
    const { html } = homeReadyCodeEmail(base);
    expect(html).toContain(`linear-gradient(${BRAND.navy},${BRAND.navy})`);
    expect(html).toContain(`linear-gradient(${BRAND.gold},${BRAND.gold})`);
    expect(html).toContain(`bgcolor="${BRAND.navy}"`);
  });

  it("escapes the name, which comes from the sign-up form", () => {
    const { html, text } = homeReadyCodeEmail({ ...base, name: '<b>Ada</b> "x"' });
    expect(html).not.toContain("<b>Ada</b>");
    expect(html).toContain(escapeHtml('Hi <b>Ada</b> "x",'));
    expect(text).toContain('Hi <b>Ada</b> "x",');
  });

  it("falls back to a plain greeting without a name", () => {
    const email = homeReadyCodeEmail({ ...base, name: "  " });
    expect(email.text.startsWith("Hello,")).toBe(true);
    expect(email.html).toContain("Hello,");
  });
});

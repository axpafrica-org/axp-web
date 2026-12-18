/**
 * The one branded layout every AXP email uses.
 *
 * Email-safe on purpose: tables for layout, inline styles, a 600px column,
 * a hosted logo (never base64) and web fonts only as an enhancement (Apple
 * Mail loads them; Gmail and Outlook fall back to Georgia / system sans).
 *
 * Colours come from axpafrica.com: navy #1A233D, gold #D4A02A, cream #F9F7F1,
 * ink #1A283E. The header is a navy band with the reversed (light) logo, so it
 * reads the same in light and dark mode. Apple Mail and Outlook.com get proper
 * dark styles through `prefers-color-scheme` / `[data-ogsc]`.
 *
 * Gmail's iPhone app ignores those and inverts colours itself, which turned
 * the navy header pale lavender and the gold rules brown. It never inverts
 * background images, so every colour that must stay as it is (the navy
 * header, the gold rules) is painted with `solidFill()`: a bgcolor plus a
 * one-colour `linear-gradient` background image.
 *
 * Every value passed in is text, not markup: callers pass plain strings and
 * this file escapes them. Only `blocks` built with the helpers below become
 * HTML.
 */

export const BRAND = {
  navy: "#1A233D",
  navyDeep: "#0E172C",
  gold: "#D4A02A",
  cream: "#F9F7F1",
  ink: "#1A283E",
  muted: "#5B6478",
  line: "#E3E2DF",
  white: "#FFFFFF"
} as const;

export const COMPANY = {
  name: "AXP Africa Limited",
  tagline: "Making Urban Living Possible",
  siteUrl: "https://www.axpafrica.com",
  siteLabel: "axpafrica.com",
  contactUrl: "https://www.axpafrica.com/contact",
  helpEmail: "info@axplimited.com",
  whatsappUrl: "https://wa.me/2349026211153",
  whatsappLabel: "+234 902 621 1153",
  // Served by the website itself (apps/client/public/images).
  logoUrl: "https://www.axpafrica.com/images/axp_logo_reversed.png"
} as const;

const SERIF = "Lora, Georgia, 'Times New Roman', serif";
const SANS = "Poppins, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/**
 * CSS for a background that keeps its colour in Gmail's dark mode on iPhone.
 * Gmail inverts background colours but not background images, so the colour
 * is also drawn as a one-colour gradient. Pair it with the bgcolor attribute
 * for Outlook on Windows, which ignores both.
 */
export function solidFill(color: string) {
  return `background-color:${color};background-image:linear-gradient(${color},${color})`;
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** A block of HTML made by the helpers below. Never built from raw input. */
export type EmailBlock = { readonly html: string };

const block = (html: string): EmailBlock => ({ html });

/** A body paragraph. */
export function paragraph(text: string, options: { muted?: boolean; small?: boolean } = {}): EmailBlock {
  const size = options.small ? 14 : 16;
  const color = options.muted ? BRAND.muted : BRAND.ink;
  const cls = options.muted ? "axp-muted" : "axp-ink";
  return block(
    `<p class="${cls}" style="margin:0 0 16px;font-family:${SANS};font-size:${size}px;line-height:1.6;color:${color}">${escapeHtml(text)}</p>`
  );
}

/** A paragraph with mixed plain text and links: [text, href?] pairs. */
export function richParagraph(
  parts: Array<string | { text: string; href: string }>,
  options: { muted?: boolean; small?: boolean } = {}
): EmailBlock {
  const size = options.small ? 14 : 16;
  const color = options.muted ? BRAND.muted : BRAND.ink;
  const cls = options.muted ? "axp-muted" : "axp-ink";
  const inner = parts
    .map((part) =>
      typeof part === "string"
        ? escapeHtml(part)
        : `<a class="axp-link" href="${escapeHtml(part.href)}" style="color:${BRAND.navy};font-weight:600;text-decoration:underline">${escapeHtml(part.text)}</a>`
    )
    .join("");
  return block(
    `<p class="${cls}" style="margin:0 0 16px;font-family:${SANS};font-size:${size}px;line-height:1.6;color:${color}">${inner}</p>`
  );
}

/** A one-time code in a shaded card, with a short note under it. */
export function codeCard(code: string, note: string): EmailBlock {
  return block(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;border-collapse:separate">` +
      `<tr><td bgcolor="${BRAND.gold}" style="${solidFill(BRAND.gold)};height:3px;border-radius:6px 6px 0 0;font-size:0;line-height:0">&nbsp;</td></tr>` +
      `<tr><td class="axp-code-card" align="center" style="background:${BRAND.cream};border:1px solid ${BRAND.line};border-top:0;border-radius:0 0 6px 6px;padding:24px 16px">` +
      `<div class="axp-code" style="font-family:${SANS};font-size:36px;line-height:1.2;font-weight:700;letter-spacing:10px;color:${BRAND.navy};margin:0 0 8px;padding-left:10px">${escapeHtml(code)}</div>` +
      `<div class="axp-muted" style="font-family:${SANS};font-size:14px;line-height:1.5;color:${BRAND.muted}">${escapeHtml(note)}</div>` +
      `</td></tr></table>`
  );
}

/** A thin rule between the main message and the small print. */
export function divider(): EmailBlock {
  return block(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px"><tr><td class="axp-rule" style="border-top:1px solid ${BRAND.line};font-size:0;line-height:0">&nbsp;</td></tr></table>`
  );
}

export type EmailLayoutInput = {
  /** Shown as the inbox preview line; hidden in the body. */
  preheader: string;
  /** Large serif heading at the top of the card. */
  heading: string;
  blocks: EmailBlock[];
  /** One line in the footer saying why they got this email. */
  reason: string;
};

/** Wraps blocks in the shared AXP header, card and footer. */
export function renderEmailHtml(input: EmailLayoutInput) {
  const year = new Date().getUTCFullYear();
  // Fills the preview after the preheader, so inbox apps don't pull in body text.
  const previewPad = "&#8199;&#847;".repeat(60);

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(input.heading)}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Lora:wght@600&family=Poppins:wght@400;600;700&display=swap');
:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0;padding:0;-webkit-text-size-adjust:100%;text-size-adjust:100%}
a{color:${BRAND.navy}}
@media (max-width:620px){
  .axp-pad{padding-left:20px!important;padding-right:20px!important}
  .axp-code{font-size:30px!important;letter-spacing:8px!important}
}
@media (prefers-color-scheme:dark){
  .axp-bg{background:${BRAND.navyDeep}!important}
  .axp-card{background:${BRAND.navy}!important;border-color:#2A3553!important}
  .axp-ink,.axp-heading{color:${BRAND.cream}!important}
  .axp-muted{color:#B5BCCB!important}
  .axp-code-card{background:#24304F!important;border-color:#2F3B5C!important}
  .axp-code{color:${BRAND.white}!important}
  .axp-link{color:${BRAND.gold}!important}
  .axp-rule{border-color:#2F3B5C!important}
  .axp-foot,.axp-foot a{color:#9AA3B5!important}
}
[data-ogsc] .axp-bg{background:${BRAND.navyDeep}!important}
[data-ogsc] .axp-card{background:${BRAND.navy}!important}
[data-ogsc] .axp-ink,[data-ogsc] .axp-heading{color:${BRAND.cream}!important}
[data-ogsc] .axp-muted{color:#B5BCCB!important}
[data-ogsc] .axp-code-card{background:#24304F!important}
[data-ogsc] .axp-code{color:${BRAND.white}!important}
[data-ogsc] .axp-link{color:${BRAND.gold}!important}
</style>
</head>
<body class="axp-bg" style="margin:0;padding:0;background:${BRAND.cream}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${BRAND.cream};opacity:0">${escapeHtml(input.preheader)}${previewPad}</div>
<table role="presentation" class="axp-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BRAND.cream}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td class="axp-header" align="center" bgcolor="${BRAND.navy}" style="${solidFill(BRAND.navy)};border-radius:6px 6px 0 0;padding:24px 24px 20px">
<a href="${COMPANY.siteUrl}" style="text-decoration:none"><img src="${COMPANY.logoUrl}" width="120" alt="AXP Africa" style="display:block;width:120px;max-width:120px;height:auto;border:0;outline:none;color:${BRAND.white};font-family:${SANS};font-size:18px;font-weight:600"></a>
</td></tr>
<tr><td class="axp-gold" bgcolor="${BRAND.gold}" style="${solidFill(BRAND.gold)};height:4px;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td class="axp-card axp-pad" bgcolor="${BRAND.white}" style="background:${BRAND.white};border:1px solid ${BRAND.line};border-top:0;border-radius:0 0 6px 6px;padding:36px 40px 24px">
<h1 class="axp-heading" style="margin:0 0 20px;font-family:${SERIF};font-size:26px;line-height:1.25;font-weight:600;color:${BRAND.navy}">${escapeHtml(input.heading)}</h1>
${input.blocks.map((b) => b.html).join("\n")}
</td></tr>
<tr><td class="axp-foot axp-pad" align="center" style="padding:24px 40px 8px;font-family:${SANS};font-size:12px;line-height:1.6;color:${BRAND.muted}">
<p style="margin:0 0 8px"><strong>${COMPANY.name}</strong> &middot; ${COMPANY.tagline}</p>
<p style="margin:0 0 8px"><a href="${COMPANY.siteUrl}" style="color:${BRAND.muted};text-decoration:underline">${COMPANY.siteLabel}</a> &middot; <a href="mailto:${COMPANY.helpEmail}" style="color:${BRAND.muted};text-decoration:underline">${COMPANY.helpEmail}</a> &middot; <a href="${COMPANY.whatsappUrl}" style="color:${BRAND.muted};text-decoration:underline">WhatsApp ${COMPANY.whatsappLabel}</a></p>
<p style="margin:0 0 8px">${escapeHtml(input.reason)}</p>
<p style="margin:0">&copy; ${year} ${COMPANY.name}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** The plain-text footer that goes under every text version. */
export function renderTextFooter(reason: string) {
  return [
    "—",
    `${COMPANY.name} · ${COMPANY.tagline}`,
    `${COMPANY.siteLabel} · ${COMPANY.helpEmail} · WhatsApp ${COMPANY.whatsappLabel}`,
    reason
  ].join("\n");
}

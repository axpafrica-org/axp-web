import { OTP_TTL_SECONDS } from "@repo/shared/homeready";
import type { EmailMessage } from "./resend";
import {
  COMPANY,
  codeCard,
  divider,
  paragraph,
  renderEmailHtml,
  renderTextFooter,
  richParagraph
} from "./email-layout";

const REASON =
  "You're getting this email because this address was used to sign up for HomeReady™ on axpafrica.com.";

/**
 * The HomeReady sign-up code email.
 *
 * The code stays at the very start of the subject line: iOS and Android read
 * it from there to offer autofill.
 */
export function homeReadyCodeEmail(input: {
  code: string;
  to: string;
  /** First or preferred name; empty falls back to a plain greeting. */
  name?: string;
  idempotencyKey: string;
}): EmailMessage {
  const minutes = OTP_TTL_SECONDS / 60;
  const name = (input.name ?? "").replace(/\s+/g, " ").trim();
  const greeting = name ? `Hi ${name},` : "Hello,";

  const html = renderEmailHtml({
    preheader: `Enter it within ${minutes} minutes to finish signing up for HomeReady™.`,
    heading: "Confirm your email",
    blocks: [
      paragraph(greeting),
      paragraph("Here's your code to finish signing up for HomeReady™. Enter it on the sign-up page to confirm this email address."),
      codeCard(input.code, `This code expires in ${minutes} minutes.`),
      divider(),
      paragraph(
        "Didn't ask for this? You can ignore this email and your sign-up won't go ahead. AXP will never ask you for this code by phone or message.",
        { muted: true, small: true }
      ),
      richParagraph(
        [
          "Need help? Email ",
          { text: COMPANY.helpEmail, href: `mailto:${COMPANY.helpEmail}` },
          " or message us on ",
          { text: "WhatsApp", href: COMPANY.whatsappUrl },
          "."
        ],
        { muted: true, small: true }
      )
    ],
    reason: REASON
  });

  const text = [
    greeting,
    "",
    `Your HomeReady verification code is ${input.code}.`,
    "",
    `Enter it on the sign-up page to confirm your email. It expires in ${minutes} minutes.`,
    "",
    "Didn't ask for this? You can ignore this email and your sign-up won't go ahead. AXP will never ask you for this code by phone or message.",
    "",
    `Need help? Email ${COMPANY.helpEmail} or WhatsApp ${COMPANY.whatsappLabel}.`,
    "",
    renderTextFooter(REASON)
  ].join("\n");

  return {
    to: input.to,
    subject: `${input.code} is your HomeReady verification code`,
    text,
    html,
    idempotencyKey: input.idempotencyKey,
    tags: ["homeready-otp"]
  };
}

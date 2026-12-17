import { env } from "../_core/env";

/**
 * Resend (https://resend.com), for transactional email.
 *
 * Plain `fetch` against POST /emails with `Authorization: Bearer <key>`.
 * Idempotency uses the `Idempotency-Key` header so a retried send never
 * delivers the same message twice. `RESEND_FROM` must be on a domain
 * verified in Resend.
 */

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Makes a retried send safe: Resend sends at most one email per key. */
  idempotencyKey: string;
  tags?: string[];
};

export class EmailSendError extends Error {
  /** Resend's error name and HTTP status. Never the recipient. */
  readonly code: string;
  readonly status: number;
  constructor(code: string, status: number) {
    super(`Email send failed (${code}, ${status}).`);
    this.name = "EmailSendError";
    this.code = code;
    this.status = status;
  }
}

export function isEmailConfigured() {
  return Boolean(env.RESEND_API_KEY && env.RESEND_FROM);
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  let response: Response;
  try {
    response = await fetch(`${env.RESEND_BASE_URL.replace(/\/+$/, "")}/emails`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": message.idempotencyKey
      },
      body: JSON.stringify({
        from: env.RESEND_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(message.tags?.length
          ? {
              tags: message.tags.map((value) => ({ name: "category", value }))
            }
          : {})
      }),
      signal: controller.signal
    });
  } catch {
    throw new EmailSendError("unreachable", 0);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { name?: unknown } | null;
    const code = typeof body?.name === "string" ? body.name : "request_failed";
    throw new EmailSendError(code, response.status);
  }
}

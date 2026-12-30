import "server-only";
import { BRAND } from "@/lib/brand";
import { asService } from "../db";
import { env } from "../env";

/** An email to send. */
export interface Email {
  userId: string | null;
  to: string;
  event: string;
  subject: string;
  name: string;
  body: string;
  url: string;
  cta: string;
}
/** Makes text safe to place inside HTML. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Builds the HTML of an email. */
export function renderEmail(m: Email): string {
  return `<!doctype html><html><body style="margin:0;background:#F3F0E9;font-family:Arial,sans-serif;color:#101820"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="560" style="max-width:560px;width:100%;background:#fff;border-top:4px solid #C58A50"><tr><td style="padding:32px"><p style="margin:0 0 24px;font-size:18px;font-weight:bold">${BRAND}</p><h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">${esc(m.subject)}</h1><p style="margin:0 0 8px;font-size:16px;line-height:1.6">Hello ${esc(m.name || "there")},</p><p style="margin:0 0 28px;font-size:16px;line-height:1.6">${esc(m.body).replace(/\n/g, "<br>")}</p><a href="${esc(m.url)}" style="display:inline-block;background:#C58A50;color:#101820;text-decoration:none;font-weight:bold;padding:14px 22px">${esc(m.cta)}</a></td></tr></table></td></tr></table></body></html>`;
}

/**
 * Providers: "log" stores the message for the admin outbox and sends nothing; "resend" sends.
 * The stored status always says which of those happened.
 */
export async function sendEmail(m: Email): Promise<"logged" | "sent" | "failed"> {
  const html = renderEmail(m);
  const e = env();
  let provider = "log";
  let status: "logged" | "sent" | "failed" = "logged";
  let error: string | null = null;
  if (e.EMAIL_PROVIDER === "resend") {
    provider = "resend";
    try {
      if (!e.RESEND_API_KEY || !e.EMAIL_FROM) throw new Error("RESEND_API_KEY and EMAIL_FROM must be set");
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${e.RESEND_API_KEY}`, "content-type": "application/json" },
        body: JSON.stringify({ from: e.EMAIL_FROM, to: [m.to], subject: m.subject, html }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) throw new Error(`Resend answered ${r.status}: ${(await r.text()).slice(0, 300)}`);
      status = "sent";
    } catch (x) {
      status = "failed";
      error = (x as Error).message;
    }
  }
  await asService((q) =>
    q(
      "insert into email_events (user_id, event, recipient, subject, html, provider, status, error) values ($1,$2,$3,$4,$5,$6,$7,$8)",
      [m.userId, m.event, m.to, m.subject, html, provider, status, error],
    ),
  );
  return status;
}

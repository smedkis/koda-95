import "server-only";

// Brevo carries the bulk "Pošlji obvestilo" sends so they don't compete with
// registration confirmations/reminders for Resend's small daily quota (and
// Brevo's free tier allows 300/day, enough for the whole list in one go).
// Transactional mail stays on Resend — see ./resend.ts.

const BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";

// Every bulk notification is tagged, so engagement stats (opens/clicks) can
// be read back for exactly these emails — see ./brevo-engagement.ts.
export const NOTIFICATION_TAG = "obvestilo";

export function isBrevoConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY);
}

// EMAIL_FROM is shared with Resend and written as `Name <address>` (or just
// an address); Brevo wants the two parts separately.
function parseSender(from: string): { name?: string; email: string } {
  const match = from.match(/^\s*(.*?)\s*<\s*([^>]+)\s*>\s*$/);
  if (!match) return { email: from.trim() };
  const name = match[1].replace(/^"|"$/g, "").trim();
  return name ? { name, email: match[2] } : { email: match[2] };
}

// Never throws — same contract as sendEmail in ./resend.ts: logs and returns
// false so the bulk send can count failures and stop on a systemic one.
export async function sendEmailViaBrevo({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<boolean> {
  const apiKey = process.env.BREVO_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    console.error(`BREVO_API_KEY or EMAIL_FROM not set — skipping email "${subject}" to ${to}`);
    return false;
  }

  try {
    const response = await fetch(BREVO_SEND_URL, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: parseSender(from),
        to: [{ email: to }],
        subject,
        htmlContent: html,
        tags: [NOTIFICATION_TAG],
      }),
    });
    if (!response.ok) {
      console.error(
        `Brevo failed to send "${subject}" to ${to}: ${response.status} ${await response.text()}`,
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Brevo failed to send "${subject}" to ${to}:`, err);
    return false;
  }
}

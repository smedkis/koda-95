import "server-only";

// Transactional SMS through Brevo (same account and API key as the bulk
// email; the key needs the "Transactional SMS" permission). Used for the
// day-before termin reminder — see lib/data/reminders.ts.

const BREVO_SMS_URL = "https://api.brevo.com/v3/transactionalSMS/sms";

// Alphanumeric sender shown instead of a number: max 11 characters, no
// colons — so "Tahografi Cuderman" itself doesn't fit; the full name goes
// at the end of the message text instead. Overridable via SMS_SENDER.
const DEFAULT_SENDER = "TC Koda 95";

// č/š/ž (and other non-GSM characters) switch an SMS to UCS-2 encoding,
// which drops the per-message limit from 160 to 70 characters — a reminder
// would then bill as 2–3 messages. Plain-ASCII text keeps it at one.
export function toSmsText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

// Phones are stored as typed: "+386 41 123 456", "041123456" or "41123456".
// Brevo wants international digits without "+" ("38641123456"). Anything
// that can't be read as a number is skipped (null) rather than guessed.
export function toSmsRecipient(phone: string): string | null {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  if (trimmed.startsWith("+")) return digits.length >= 8 ? digits : null;
  if (digits.startsWith("00")) return digits.length >= 10 ? digits.slice(2) : null;
  if (digits.startsWith("386") && digits.length === 11) return digits;
  // Slovenian national format: 0 + 8 digits, or the 8 digits on their own.
  if (digits.startsWith("0") && digits.length === 9) return `386${digits.slice(1)}`;
  if (digits.length === 8) return `386${digits}`;
  return null;
}

// Never throws — logs and returns false, like the email senders, so the
// reminder job can count failures and carry on with the next driver.
export async function sendSms({
  to,
  content,
  tag,
}: {
  to: string;
  content: string;
  tag?: string;
}): Promise<boolean> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    console.error(`BREVO_API_KEY not set — skipping SMS to ${to}`);
    return false;
  }

  try {
    const response = await fetch(BREVO_SMS_URL, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: process.env.SMS_SENDER || DEFAULT_SENDER,
        recipient: to,
        content,
        type: "transactional",
        ...(tag ? { tag } : {}),
      }),
    });
    if (!response.ok) {
      console.error(`Brevo SMS to ${to} failed: ${response.status} ${await response.text()}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Brevo SMS to ${to} failed:`, err);
    return false;
  }
}

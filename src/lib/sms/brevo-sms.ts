import "server-only";

// Transactional SMS through Brevo (same account and API key as the bulk
// email; the key needs the "Transactional SMS" permission). Used for the
// day-before termin reminder — see lib/data/reminders.ts.

const BREVO_SMS_URL = "https://api.brevo.com/v3/transactionalSMS/sms";

// Alphanumeric sender shown instead of a number: max 11 characters (letters,
// digits, spaces — "TC Koda 95" was tested and delivered to A1 and Telekom),
// so "Tahografi Cuderman" itself doesn't fit; the full name goes at the end
// of the message text instead. Overridable via SMS_SENDER.
const DEFAULT_SENDER = "TC Koda 95";

export { toSmsText } from "./gsm";

// Phones are stored as typed: "+386 41 123 456", "041123456", "41123456" —
// and the public form's country picker can also produce "+386 041 123 456"
// (dial code + the national number with its leading 0). Brevo wants
// international digits without "+" ("38641123456"). Anything that can't be
// read as a number is skipped (null) rather than guessed.
const TRUNK_ZERO_COUNTRY_CODES = ["386", "385", "381", "382", "387", "389", "43", "49", "36"];

function dropTrunkZero(international: string): string {
  for (const code of TRUNK_ZERO_COUNTRY_CODES) {
    if (international.startsWith(`${code}0`)) return code + international.slice(code.length + 1);
  }
  return international;
}

export function toSmsRecipient(phone: string): string | null {
  // "+386 +38640…" or "+386 0038640…" (dial code picked, then the full
  // number typed again): the last "+" or "00" prefix starts the real number.
  let start = phone.lastIndexOf("+");
  const doubleZero = /(?:^|\s)00(?=\d)/g;
  for (let match = doubleZero.exec(phone); match; match = doubleZero.exec(phone)) {
    const index = match.index + match[0].indexOf("00");
    if (index > start) start = index;
  }
  const realNumber = start > 0 ? phone.slice(start) : phone;
  const trimmed = realNumber.trim().replace(/^00/, "+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  let international: string | null = null;
  if (trimmed.startsWith("+")) international = digits;
  else if (digits.startsWith("00")) international = digits.slice(2);
  else if (digits.startsWith("386") && digits.length >= 11) international = digits;
  // Slovenian national format: 0 + 8 digits, or the 8 digits on their own.
  else if (digits.startsWith("0") && digits.length === 9) international = `386${digits.slice(1)}`;
  else if (digits.length === 8) international = `386${digits}`;
  if (!international) return null;
  const normalised = dropTrunkZero(international);
  return normalised.length >= 10 && normalised.length <= 15 ? normalised : null;
}

// Logs never carry a full phone number.
function maskPhone(phone: string): string {
  return phone.length > 5 ? `${phone.slice(0, 5)}…${phone.slice(-2)}` : "…";
}

export function isSmsConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY);
}

const SMS_TIMEOUT_MS = 10_000;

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
    console.error(`BREVO_API_KEY not set — skipping SMS to ${maskPhone(to)}`);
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
      // A stalled call must not hold up the reminders for everyone after it.
      signal: AbortSignal.timeout(SMS_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(
        `Brevo SMS to ${maskPhone(to)} failed: ${response.status} ${await response.text()}`,
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Brevo SMS to ${maskPhone(to)} failed:`, err);
    return false;
  }
}

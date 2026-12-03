// Pure display-formatting helpers shared by server data modules and client
// components (e.g. AdminTerminForm's live preview), so no "server-only"
// guard here.

import sl from "../../messages/sl.json";
import en from "../../messages/en.json";
import sr from "../../messages/sr.json";
import { gsmLength, toSmsText } from "./sms/gsm";

// Admin has no i18n (single language, always Slovenian), and is by far the
// most common caller of the locale-aware helpers below — defaulting to "sl"
// means those call sites don't need to pass anything. Public-facing callers
// (termin pages, registration emails) pass the visitor's real locale
// explicitly. Plain static imports rather than next-intl's getTranslations
// because these are synchronous, non-React helpers used from both server
// data modules and client components (e.g. AdminTerminForm's live preview).
type Messages = {
  Weekdays: string[];
  TerminTitle: { redna: string; zacetna: string };
  Programs: { zacetna: { priceFrom: string } };
};
const MESSAGES: Record<string, Messages> = { sl, en, sr };

function getMessages(locale: string): Messages {
  return MESSAGES[locale] ?? MESSAGES.sl;
}

export function formatSlovenianDate(isoDate: string, locale = "sl"): string {
  const date = new Date(`${isoDate}T00:00:00`);
  const weekday = getMessages(locale).Weekdays[date.getDay()];
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${weekday}, ${day}.${month}. ${date.getFullYear()}`;
}

// Pieces for the tear-off-calendar tile on the public termin card.
// Serbian is pinned to Latin script (plain "sr" formats in Cyrillic, unlike
// the rest of the site).
const LONG_DATE_LOCALES: Record<string, string> = { sl: "sl-SI", en: "en-GB", sr: "sr-Latn-RS" };

// { month: "DEC", day: "4", weekday: "petek" }.
export function getCalendarParts(isoDate: string, locale = "sl") {
  const date = new Date(`${isoDate}T00:00:00`);
  const intlLocale = LONG_DATE_LOCALES[locale] ?? "sl-SI";
  const month = new Intl.DateTimeFormat(intlLocale, { month: "short" })
    .format(date)
    .replace(".", "")
    .toUpperCase();
  const weekday = new Intl.DateTimeFormat(intlLocale, { weekday: "long" }).format(date);
  return { month, day: String(date.getDate()), weekday };
}

// Day-before SMS reminder text in the driver's language, already reduced to
// GSM-7 (see lib/sms/gsm) and kept within one SMS (160 septets):
// the friendly sign-off, then the signature, are dropped if a long address
// would otherwise push it into a second billed message.
export function buildTerminReminderSms({
  locale,
  dateISO,
  startTime,
  address,
  today = todayIso(),
}: {
  locale: string;
  dateISO: string;
  startTime: string | null;
  address: string | null;
  // Lets the text say "jutri"/"danes" only when that's true — the automatic
  // reminder always runs the day before, but an admin can send one by hand
  // on any day.
  today?: string;
}): string {
  const date = new Date(`${dateISO}T00:00:00`);
  // Mid-sentence weekday: lowercase in Slovenian/Serbian, capitalised in English.
  const weekdayName = getMessages(locale).Weekdays[date.getDay()];
  const weekday = locale === "en" ? weekdayName : weekdayName.toLowerCase();
  const day = `${date.getDate()}.${date.getMonth() + 1}.`;
  const daysAhead = Math.round(
    (Date.parse(`${dateISO}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  const relative = (words: { today: string; tomorrow: string }) =>
    daysAhead === 0 ? `${words.today}, ` : daysAhead === 1 ? `${words.tomorrow}, ` : "";
  const time = startTime ? toHoursMinutes(startTime).replace(":", ".") : null;

  const parts =
    locale === "en"
      ? {
          lead: `Reminder: ${relative({ today: "today", tomorrow: "tomorrow" })}${weekday} ${day}${time ? `, at ${time}` : ""} you have Koda 95 training`,
          place: address ? ` at ${address}.` : ".",
          greeting: " Kind regards,",
        }
      : locale === "sr"
        ? {
            lead: `Podsetnik: ${relative({ today: "danas", tomorrow: "sutra" })}${weekday} ${day}${time ? `, u ${time}` : ""} imate obuku Koda 95`,
            place: address ? ` na adresi ${address}.` : ".",
            greeting: " Srdacan pozdrav,",
          }
        : {
            lead: `Opomnik: ${relative({ today: "danes", tomorrow: "jutri" })}${weekday} ${day}${time ? `, ob ${time}` : ""} imate usposabljanje Koda 95`,
            place: address ? ` na naslovu ${address}.` : ".",
            greeting: " Lep pozdrav,",
          };
  const signature = " Tahografi Cuderman";

  const candidates = [
    parts.lead + parts.place + parts.greeting + signature,
    parts.lead + parts.place + signature,
    parts.lead + parts.place,
  ];
  const asSent = candidates.map(toSmsText);
  return asSent.find((text) => gsmLength(text) <= 160) ?? asSent[asSent.length - 1];
}

// Free spots shown publicly for a termin. The registered count is nudged
// up by 0–2 (deterministic per termin, so it's stable across reloads) so a
// session with 0–1 real signups doesn't read as "nobody wants this" — kept
// small so it stays close to the real number. Shared by the termin card and
// the public termini API/embed so both always show the same number; keyed
// on the termin's path without any query string (?vir=…).
export const SCARCE_SPOTS_THRESHOLD = 3;

function hashToRange(value: string, min: number, max: number): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return min + (Math.abs(hash) % (max - min + 1));
}

export function displayedSpotsLeft(terminPath: string, capacity: number, registered: number): number {
  const jitter = hashToRange(terminPath.split("?")[0], 0, 2);
  const displayedRegistered = Math.min(capacity, registered + jitter);
  return Math.max(0, capacity - displayedRegistered);
}

// Postgres `time` columns come back as "HH:MM:SS" — both this and a plain
// "HH:MM" (native <input type="time"> value) need to work.
export function toHoursMinutes(time: string): string {
  return time.slice(0, 5);
}

export function formatTimeRange(
  start: string | null,
  end: string | null,
): string | undefined {
  if (start === null || end === null) return undefined;
  return `${toHoursMinutes(start).replace(":", ".")} - ${toHoursMinutes(end).replace(":", ".")}`;
}

export function buildTerminTitle(
  program: "redna" | "zacetna",
  modul?: number | null,
  locale = "sl",
): string {
  const messages = getMessages(locale).TerminTitle;
  return program === "redna"
    ? messages.redna.replace("{modul}", String(modul))
    : messages.zacetna;
}

// The modul number is always the trailing "(... 1234)" in the title,
// regardless of which language's word for "Module" precedes it.
export function parseModul(title: string): string | undefined {
  const match = title.match(/\(\D*(\d{4})\)\s*$/);
  return match ? match[1] : undefined;
}

// Začetno usposabljanje termini can go live with no fixed price yet — rather
// than showing nothing, the public site shows a "starting from" estimate
// (client-provided figure) instead. Redna termini always have a real price
// by the time they're published, so no program arg means no fallback.
export function formatPriceEur(
  priceEur: number | null,
  program?: "redna" | "zacetna",
  locale = "sl",
): string | undefined {
  if (priceEur === null) {
    return program === "zacetna" ? getMessages(locale).Programs.zacetna.priceFrom : undefined;
  }
  return `${priceEur} EUR z DDV`;
}

// Today's date in Slovenia (YYYY-MM-DD). The business runs on Slovenian
// time, and UTC would roll over an hour or two late — e.g. at 00:30 CET a
// termin from "yesterday" would still count as upcoming/enrolled.
export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Ljubljana" }).format(new Date());
}

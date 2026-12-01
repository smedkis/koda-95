// GSM-7 text helpers for SMS. No server-only import, so the reminder text
// builder (lib/termini-format) can measure messages exactly as sent.
//
// Any character outside the GSM-7 alphabet (č/š/ž, curly quotes, dashes, …)
// switches the whole SMS to UCS-2, where one message holds 70 characters
// instead of 160 — a reminder would bill as 2–3 messages. So text is
// reduced to GSM-7 before sending, and its length counted in GSM septets.

const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?" +
  "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
// Extended characters are allowed but cost two septets each.
const GSM_EXTENDED = "^{}\\[~]|€";

const REPLACEMENTS: [RegExp, string][] = [
  [/[–—−]/g, "-"],
  [/[“”„«»]/g, '"'],
  [/[‘’‚]/g, "'"],
  [/…/g, "..."],
  [/đ/g, "d"],
  [/Đ/g, "D"],
  [/ /g, " "],
];

export function toSmsText(text: string): string {
  let result = text;
  for (const [pattern, replacement] of REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }
  // Strip diacritics (č → c), then drop anything still outside GSM-7.
  result = result.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return Array.from(result)
    .filter((char) => GSM_BASIC.includes(char) || GSM_EXTENDED.includes(char))
    .join("");
}

export function gsmLength(text: string): number {
  return Array.from(text).reduce((sum, char) => sum + (GSM_EXTENDED.includes(char) ? 2 : 1), 0);
}

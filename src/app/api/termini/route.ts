import { listPublicTermini } from "@/lib/data/termini";
import type { ProgramKey } from "@/lib/supabase/database.types";
import { getSiteUrl } from "@/lib/site-url";
import { displayedSpotsLeft, SCARCE_SPOTS_THRESHOLD, todayIso } from "@/lib/termini-format";

// Public, read-only list of upcoming termini for the embed on the main
// Webflow site (public/embed/termini.js). Only data that's already on the
// public termin pages; CORS is open since it's public and read-only.
// ?program=redna|zacetna|vse (default vse) &limit=1..10 (default 3)

const PROGRAMS: Record<string, ProgramKey[]> = {
  redna: ["redna-koda-95"],
  zacetna: ["zacetna-koda-95"],
  vse: ["redna-koda-95", "zacetna-koda-95"],
};

const HEADERS = {
  "access-control-allow-origin": "*",
  // Fresh enough for a list of sessions, light on the database.
  "cache-control": "public, s-maxage=300, stale-while-revalidate=600",
};
// Errors must never be cached, or a brief DB hiccup would stick for minutes.
const ERROR_HEADERS = { "access-control-allow-origin": "*", "cache-control": "no-store" };

function parseLimit(raw: string | null): number {
  const value = raw === null || raw.trim() === "" ? NaN : Number(raw);
  if (!Number.isFinite(value)) return 3;
  return Math.min(10, Math.max(1, Math.floor(value)));
}

// Slovenian wall-clock time as "HH.MM", comparable with timeRange strings.
function nowHhMm(): string {
  return new Intl.DateTimeFormat("sl-SI", {
    timeZone: "Europe/Ljubljana",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date())
    .replace(":", ".");
}

// A session later today is still bookable; one that has already ended isn't.
function hasEnded(dateISO: string, timeRange: string | undefined): boolean {
  if (dateISO !== todayIso() || !timeRange) return false;
  const end = timeRange.split("-")[1]?.trim();
  return Boolean(end) && end.padStart(5, "0") <= nowHhMm();
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const programs = PROGRAMS[params.get("program") ?? "vse"] ?? PROGRAMS.vse;
  const limit = parseLimit(params.get("limit"));
  const source = params.get("vir") ?? "website";

  try {
    const lists = await Promise.all(
      programs.map(async (program) =>
        (await listPublicTermini(program, "sl")).map((termin) => ({
          ...termin,
          program: program === "redna-koda-95" ? "redna" : "zacetna",
        })),
      ),
    );
    const siteUrl = getSiteUrl();
    const termini = lists
      .flat()
      .filter((termin) => !hasEnded(termin.dateISO, termin.timeRange))
      .sort((a, b) => a.dateISO.localeCompare(b.dateISO))
      .slice(0, limit)
      .map((termin) => ({
        title: termin.title,
        date: termin.date,
        dateISO: termin.dateISO,
        timeRange: termin.timeRange ?? null,
        address: termin.address ?? null,
        price: termin.price ?? null,
        program: termin.program,
        // Same number (and scarcity cut-off) as the termin card on the site.
        spotsLeft:
          termin.capacity !== undefined && termin.attendeeCount !== undefined
            ? displayedSpotsLeft(termin.href, termin.capacity, termin.attendeeCount)
            : null,
        url: `${siteUrl}${termin.href}?vir=${encodeURIComponent(source)}`,
      }));
    return Response.json(
      { termini, scarceThreshold: SCARCE_SPOTS_THRESHOLD },
      { headers: HEADERS },
    );
  } catch (err) {
    console.error("Public termini API failed:", err);
    return Response.json({ termini: [] }, { status: 500, headers: ERROR_HEADERS });
  }
}

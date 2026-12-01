import { listPublicTermini } from "@/lib/data/termini";
import type { ProgramKey } from "@/lib/supabase/database.types";
import { getSiteUrl } from "@/lib/site-url";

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

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const programs = PROGRAMS[params.get("program") ?? "vse"] ?? PROGRAMS.vse;
  const limit = Math.min(10, Math.max(1, Number(params.get("limit")) || 3));
  const source = params.get("vir") ?? "website";

  try {
    const lists = await Promise.all(programs.map((program) => listPublicTermini(program, "sl")));
    const siteUrl = getSiteUrl();
    const termini = lists
      .flat()
      .sort((a, b) => a.dateISO.localeCompare(b.dateISO))
      .slice(0, limit)
      .map((termin) => ({
        title: termin.title,
        date: termin.date,
        dateISO: termin.dateISO,
        timeRange: termin.timeRange ?? null,
        address: termin.address ?? null,
        price: termin.price ?? null,
        spotsLeft:
          termin.capacity !== undefined && termin.attendeeCount !== undefined
            ? Math.max(0, termin.capacity - termin.attendeeCount)
            : null,
        url: `${siteUrl}${termin.href}?vir=${encodeURIComponent(source)}`,
      }));
    return Response.json({ termini }, { headers: HEADERS });
  } catch (err) {
    console.error("Public termini API failed:", err);
    return Response.json({ termini: [] }, { status: 500, headers: HEADERS });
  }
}

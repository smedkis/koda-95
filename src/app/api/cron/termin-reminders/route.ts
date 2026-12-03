import { sendTerminReminders } from "@/lib/data/reminders";
import { todayIso } from "@/lib/termini-format";

// Vercel Cron calls this twice a day (see vercel.json): 07:00 UTC (8:00 in
// winter, 9:00 in summer) and 16:00 UTC (17:00 / 18:00) to catch people who register for tomorrow
// after the morning run — per-channel sent-at claims mean nobody gets two.
// Each call comes with an `Authorization: Bearer $CRON_SECRET` header it adds automatically when
// CRON_SECRET is set as an env var — this check rejects anyone else who
// finds the URL.
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  // ?date=YYYY-MM-DD lets a manual test run target a specific termin
  // instead of always "tomorrow" — Vercel's own scheduled trigger never
  // sends this param.
  const dateOverride = new URL(request.url).searchParams.get("date") ?? undefined;
  // A manual run for a past date would text and email real drivers a
  // "tomorrow" reminder for training that already happened.
  if (dateOverride && (!/^\d{4}-\d{2}-\d{2}$/.test(dateOverride) || dateOverride < todayIso())) {
    return Response.json({ error: "date must be YYYY-MM-DD and not in the past" }, { status: 400 });
  }
  const result = await sendTerminReminders(dateOverride);
  return Response.json(result);
}

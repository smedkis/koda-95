import "server-only";
import { NOTIFICATION_TAG } from "./brevo";

// Reads back, per recipient, when the latest bulk notification was sent and
// whether it was opened / clicked, from Brevo's transactional event log.
// Only notifications sent through Brevo (tagged NOTIFICATION_TAG) have this;
// older Resend sends simply have no entry.
//
// "Opened" is approximate by nature: Apple Mail Privacy Protection and
// similar proxies load the tracking pixel automatically (Brevo reports
// those as loadedByProxy), so a click is the only reliable signal of real
// interest — the admin UI ranks clicked above opened for that reason.

export type NotificationEngagementStatus = "clicked" | "opened" | "not_opened";
export type NotificationEngagement = { status: NotificationEngagementStatus; sentAt: string };

type BrevoEvent = { email: string; date: string; event: string };

const EVENTS_URL = "https://api.brevo.com/v3/smtp/statistics/events";
const PAGE_LIMIT = 2500;
const MAX_PAGES = 20;
// Brevo keeps transactional event logs for a limited window; 90 days is the
// most the `days` filter accepts.
const LOOKBACK_DAYS = 90;

async function fetchEvents(apiKey: string, event: string): Promise<BrevoEvent[]> {
  const events: BrevoEvent[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      event,
      tags: NOTIFICATION_TAG,
      days: String(LOOKBACK_DAYS),
      limit: String(PAGE_LIMIT),
      offset: String(page * PAGE_LIMIT),
    });
    const response = await fetch(`${EVENTS_URL}?${params}`, {
      headers: { "api-key": apiKey, accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Brevo events ${event}: ${response.status}`);
    const body = (await response.json()) as { events?: BrevoEvent[] };
    const batch = body.events ?? [];
    events.push(...batch);
    if (batch.length < PAGE_LIMIT) break;
  }
  return events;
}

function latestByEmail(events: BrevoEvent[]): Map<string, string> {
  const latest = new Map<string, string>();
  for (const { email, date } of events) {
    const key = email.toLowerCase();
    const current = latest.get(key);
    if (!current || Date.parse(date) > Date.parse(current)) latest.set(key, date);
  }
  return latest;
}

// Returns null when Brevo isn't configured or can't be reached — the admin
// table then just shows dates without open/click info.
export async function getNotificationEngagement(): Promise<Map<
  string,
  NotificationEngagement
> | null> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return null;

  try {
    const [requests, opens, proxyLoads, clicks] = await Promise.all(
      ["requests", "opened", "loadedByProxy", "clicks"].map((event) => fetchEvents(apiKey, event)),
    );
    const lastSent = latestByEmail(requests);
    const lastOpen = latestByEmail([...opens, ...proxyLoads]);
    const lastClick = latestByEmail(clicks);

    const engagement = new Map<string, NotificationEngagement>();
    for (const [email, sentAt] of lastSent) {
      const sent = Date.parse(sentAt);
      const clicked = lastClick.has(email) && Date.parse(lastClick.get(email)!) >= sent;
      const opened = lastOpen.has(email) && Date.parse(lastOpen.get(email)!) >= sent;
      engagement.set(email, {
        status: clicked ? "clicked" : opened ? "opened" : "not_opened",
        sentAt,
      });
    }
    return engagement;
  } catch (err) {
    console.error("Could not load notification engagement from Brevo:", err);
    return null;
  }
}

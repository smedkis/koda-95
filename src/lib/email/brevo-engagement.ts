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

type BrevoEvent = { email: string; date: string; event: string; messageId?: string };

const EVENTS_URL = "https://api.brevo.com/v3/smtp/statistics/events";
const PAGE_LIMIT = 2500;
const MAX_PAGES = 20;
// Brevo keeps transactional event logs for a limited window; 90 days is the
// most the `days` filter accepts.
const LOOKBACK_DAYS = 90;
// The engagement data is optional — the page must never hang waiting for
// Brevo. Each request and the whole lookup are capped.
const REQUEST_TIMEOUT_MS = 5000;
const TOTAL_TIMEOUT_MS = 8000;

async function fetchEvents(apiKey: string, event: string): Promise<BrevoEvent[]> {
  const events: BrevoEvent[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      event,
      // Brevo documents `tags` as a serialized array.
      tags: JSON.stringify([NOTIFICATION_TAG]),
      days: String(LOOKBACK_DAYS),
      limit: String(PAGE_LIMIT),
      offset: String(page * PAGE_LIMIT),
    });
    const response = await fetch(`${EVENTS_URL}?${params}`, {
      headers: { "api-key": apiKey, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Brevo events ${event}: ${response.status}`);
    const body = (await response.json()) as { events?: BrevoEvent[] };
    const batch = body.events ?? [];
    events.push(...batch);
    if (batch.length < PAGE_LIMIT) break;
  }
  return events;
}

function latestByEmail(events: BrevoEvent[]): Map<string, BrevoEvent> {
  const latest = new Map<string, BrevoEvent>();
  for (const event of events) {
    const key = event.email.toLowerCase();
    const current = latest.get(key);
    if (!current || Date.parse(event.date) > Date.parse(current.date)) latest.set(key, event);
  }
  return latest;
}

// Message ids each email opened/clicked — matched against the id of the
// latest send, so a late click on an older notification isn't credited to
// the newest one.
function messageIdsByEmail(events: BrevoEvent[]): Map<string, Set<string>> {
  const byEmail = new Map<string, Set<string>>();
  for (const { email, messageId } of events) {
    if (!messageId) continue;
    const key = email.toLowerCase();
    const set = byEmail.get(key) ?? new Set<string>();
    set.add(messageId);
    byEmail.set(key, set);
  }
  return byEmail;
}

async function loadEngagement(apiKey: string): Promise<Map<string, NotificationEngagement>> {
  const [requests, opens, proxyLoads, clicks] = await Promise.all(
    ["requests", "opened", "loadedByProxy", "clicks"].map((event) => fetchEvents(apiKey, event)),
  );
  const lastSent = latestByEmail(requests);
  const openedIds = messageIdsByEmail([...opens, ...proxyLoads]);
  const clickedIds = messageIdsByEmail(clicks);

  const engagement = new Map<string, NotificationEngagement>();
  for (const [email, sent] of lastSent) {
    const id = sent.messageId;
    const clicked = Boolean(id && clickedIds.get(email)?.has(id));
    const opened = Boolean(id && openedIds.get(email)?.has(id));
    engagement.set(email, {
      status: clicked ? "clicked" : opened ? "opened" : "not_opened",
      sentAt: sent.date,
    });
  }
  return engagement;
}

// Returns null when Brevo isn't configured, fails or is too slow — the admin
// table then just shows dates without open/click info.
export async function getNotificationEngagement(): Promise<Map<
  string,
  NotificationEngagement
> | null> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return null;

  try {
    return await Promise.race([
      loadEngagement(apiKey),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("timed out")), TOTAL_TIMEOUT_MS),
      ),
    ]);
  } catch (err) {
    console.error("Could not load notification engagement from Brevo:", err);
    return null;
  }
}

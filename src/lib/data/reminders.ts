import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { programKeyToShort } from "./termini";
import { logRegistrationEvent } from "./registrations";
import { sendEmail } from "@/lib/email/resend";
import { sendSms, toSmsRecipient, toSmsText } from "@/lib/sms/brevo-sms";
import { buildTerminReminderEmail, getLogoAttachment } from "@/lib/email/templates";
import {
  buildTerminReminderSms,
  buildTerminTitle,
  formatSlovenianDate,
  formatTimeRange,
} from "@/lib/termini-format";
import type { PrijaveRow, TerminiRow, VozniciRow } from "@/lib/supabase/database.types";

type JoinedPrijava = PrijaveRow & { vozniki: VozniciRow; termini: TerminiRow };

function tomorrowIso(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
}

// Run once a day (see the termin-reminders cron route) — reminds everyone
// registered for a session happening tomorrow, regardless of form/payment
// status (this is just "don't forget", not tied to registration
// completeness), by email and by SMS. Each channel has its own sent-at
// column (reminder_sent_at / sms_reminder_sent_at), so a retried or
// duplicate cron run never double-sends either one, a failure on one
// channel doesn't hold back the other, and a driver without an email still
// gets the SMS (and vice versa).
// dateOverride exists only so the cron route's manual test trigger can point
// this at a specific termin's date instead of always "tomorrow".
export async function sendTerminReminders(dateOverride?: string): Promise<{
  sent: number;
  failed: number;
  smsSent: number;
  smsFailed: number;
}> {
  const client = getSupabaseServerClient();
  const targetDate = dateOverride ?? tomorrowIso();
  const empty = { sent: 0, failed: 0, smsSent: 0, smsFailed: 0 };

  const { data: termini, error: terminiError } = await client
    .from("termini")
    .select("id")
    .eq("date", targetDate);
  if (terminiError) throw new Error(terminiError.message);
  if (!termini || termini.length === 0) return empty;

  const { data, error } = await client
    .from("prijave")
    .select("*, vozniki(*), termini(*)")
    .in(
      "termin_id",
      termini.map((termin) => termin.id),
    )
    .or("reminder_sent_at.is.null,sms_reminder_sent_at.is.null");
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as unknown as JoinedPrijava[];
  const attachments = [getLogoAttachment()];
  const result = { ...empty };

  for (const row of rows) {
    if (!row.reminder_sent_at && row.vozniki.email) {
      const { subject, html } = await buildTerminReminderEmail({
        locale: row.locale,
        driverName: row.vozniki.full_name,
        terminTitle: buildTerminTitle(
          programKeyToShort(row.termini.program),
          row.termini.modul,
          row.locale,
        ),
        terminDate: formatSlovenianDate(row.termini.date, row.locale),
        timeRange: formatTimeRange(row.termini.start_time, row.termini.end_time),
        address: row.termini.address ?? undefined,
      });

      if (await sendEmail({ to: row.vozniki.email, subject, html, attachments })) {
        result.sent += 1;
        await client
          .from("prijave")
          .update({ reminder_sent_at: new Date().toISOString() })
          .eq("id", row.id);
        await logRegistrationEvent(row.id, "Voznik je bil obveščen o jutrišnjem terminu.");
      } else {
        result.failed += 1;
      }
    }

    const smsTo = row.vozniki.phone ? toSmsRecipient(row.vozniki.phone) : null;
    if (!row.sms_reminder_sent_at && smsTo) {
      const content = toSmsText(
        buildTerminReminderSms({
          locale: row.locale,
          dateISO: row.termini.date,
          startTime: row.termini.start_time,
          address: row.termini.address,
        }),
      );
      if (await sendSms({ to: smsTo, content, tag: "opomnik" })) {
        result.smsSent += 1;
        await client
          .from("prijave")
          .update({ sms_reminder_sent_at: new Date().toISOString() })
          .eq("id", row.id);
        await logRegistrationEvent(row.id, "Voznik je prejel SMS opomnik o jutrišnjem terminu.");
      } else {
        result.smsFailed += 1;
      }
    }
  }

  return result;
}

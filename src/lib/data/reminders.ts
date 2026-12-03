import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { programKeyToShort } from "./termini";
import { logRegistrationEvent } from "./registrations";
import { sendEmail } from "@/lib/email/resend";
import { isSmsConfigured, sendSms, toSmsRecipient } from "@/lib/sms/brevo-sms";
import {
  buildTerminReminderEmail,
  getLogoAttachment,
} from "@/lib/email/templates";
import {
  buildTerminReminderSms,
  buildTerminTitle,
  formatSlovenianDate,
  formatTimeRange,
} from "@/lib/termini-format";
import type {
  PrijaveRow,
  TerminiRow,
  VozniciRow,
} from "@/lib/supabase/database.types";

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
// gets the SMS (and vice versa). Needs the sms_reminder_sent_at column
// (migration 20261201090000) — without it the query below fails and no
// reminder of either kind goes out, so apply the migration before deploying.
// dateOverride exists only so the cron route's manual test trigger can point
// this at a specific termin's date instead of always "tomorrow".
export async function sendTerminReminders(dateOverride?: string): Promise<{
  sent: number;
  failed: number;
  smsSent: number;
  smsFailed: number;
  releaseErrors: number;
}> {
  const client = getSupabaseServerClient();
  const targetDate = dateOverride ?? tomorrowIso();
  const empty = { sent: 0, failed: 0, smsSent: 0, smsFailed: 0, releaseErrors: 0 };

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
  const smsEnabled = isSmsConfigured();

  // Claim a channel for a row before sending: the sent-at column is set
  // only if it's still null, so two overlapping runs can't both send. If the
  // send then fails, the claim is released so a later run can retry.
  const claim = async (
    id: string,
    column: "reminder_sent_at" | "sms_reminder_sent_at",
  ) => {
    const { data: claimed, error: claimError } = await client
      .from("prijave")
      .update(
        column === "reminder_sent_at"
          ? { reminder_sent_at: new Date().toISOString() }
          : { sms_reminder_sent_at: new Date().toISOString() },
      )
      .eq("id", id)
      .is(column, null)
      .select("id");
    if (claimError) {
      console.error(
        `Could not claim ${column} for prijava ${id}:`,
        claimError.message,
      );
      return false;
    }
    return (claimed ?? []).length > 0;
  };
  // A release that fails would leave the row marked as sent with nothing
  // delivered, so later runs would skip it — log it loudly and count it.
  const release = async (
    id: string,
    column: "reminder_sent_at" | "sms_reminder_sent_at",
  ) => {
    const { error: releaseError } = await client
      .from("prijave")
      .update(
        column === "reminder_sent_at"
          ? { reminder_sent_at: null }
          : { sms_reminder_sent_at: null },
      )
      .eq("id", id);
    if (releaseError) {
      console.error(
        `Could not release ${column} for prijava ${id} — it will not be retried:`,
        releaseError.message,
      );
      result.releaseErrors += 1;
    }
  };

  for (const row of rows) {
    if (
      !row.reminder_sent_at &&
      row.vozniki.email &&
      (await claim(row.id, "reminder_sent_at"))
    ) {
      // Only a failure before or during the send releases the claim; once
      // the email is out, a later error (e.g. logging) must not cause a resend.
      let delivered = false;
      try {
        const { subject, html } = await buildTerminReminderEmail({
          locale: row.locale,
          driverName: row.vozniki.full_name,
          terminTitle: buildTerminTitle(
            programKeyToShort(row.termini.program),
            row.termini.modul,
            row.locale,
          ),
          terminDate: formatSlovenianDate(row.termini.date, row.locale),
          timeRange: formatTimeRange(
            row.termini.start_time,
            row.termini.end_time,
          ),
          address: row.termini.address ?? undefined,
        });
        delivered = await sendEmail({
          to: row.vozniki.email,
          subject,
          html,
          attachments,
        });
      } catch (err) {
        console.error(`Email reminder for prijava ${row.id} failed:`, err);
      }
      if (delivered) {
        result.sent += 1;
        await logRegistrationEvent(
          row.id,
          "Voznik je bil obveščen o jutrišnjem terminu.",
        ).catch((err) => console.error("Could not log reminder event:", err));
      } else {
        result.failed += 1;
        await release(row.id, "reminder_sent_at");
      }
    }

    // No Brevo key → the SMS channel is simply off (nothing to count as failed).
    const smsTo =
      smsEnabled && row.vozniki.phone
        ? toSmsRecipient(row.vozniki.phone)
        : null;
    if (
      !row.sms_reminder_sent_at &&
      smsTo &&
      (await claim(row.id, "sms_reminder_sent_at"))
    ) {
      let delivered = false;
      try {
        const content = buildTerminReminderSms({
          locale: row.locale,
          dateISO: row.termini.date,
          startTime: row.termini.start_time,
          address: row.termini.address,
        });
        delivered = await sendSms({ to: smsTo, content, tag: "opomnik" });
      } catch (err) {
        console.error(`SMS reminder for prijava ${row.id} failed:`, err);
      }
      if (delivered) {
        result.smsSent += 1;
        await logRegistrationEvent(
          row.id,
          "Voznik je prejel SMS opomnik o jutrišnjem terminu.",
        ).catch((err) => console.error("Could not log reminder event:", err));
      } else {
        result.smsFailed += 1;
        await release(row.id, "sms_reminder_sent_at");
      }
    }
  }

  return result;
}

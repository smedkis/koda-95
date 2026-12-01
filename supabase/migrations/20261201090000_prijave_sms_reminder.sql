-- Day-before SMS reminder, tracked separately from the email one so each
-- channel can be sent (and retried) on its own: a driver with no email still
-- gets the SMS, and a failed SMS doesn't block or repeat the email.
alter table prijave add column sms_reminder_sent_at timestamptz;

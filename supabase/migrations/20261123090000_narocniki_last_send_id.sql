-- Bulk "Pošlji obvestilo" dedup moves from per-termin (notified_termin_ids,
-- which blocked ever re-announcing a termin) to per send: each send gets an
-- id, and a contact is stamped with it as soon as their email goes out. A
-- resumed send skips everyone already stamped with its id — no matter which
-- browser resumes it or why it stopped (quota, closed tab, network) — while
-- a new send (new id) reaches everyone selected again.
alter table narocniki add column last_send_id text;

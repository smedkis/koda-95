"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AdminBreadcrumbs } from "./AdminBreadcrumbs";
import { Box } from "@/components/ui/Box";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Heading2, Heading3, Text, TextMedium } from "@/components/ui/Typography";
import { sendBulkNotificationAction } from "@/app/(admin)/admin/obvescanje/actions";

export type TerminOption = {
  id: string;
  program: "redna" | "zacetna";
  date: string;
};

export type NarocnikStatus = "never" | "was_enrolled" | "enrolled";

export type NarocnikOption = {
  email: string;
  status: NarocnikStatus;
};

const PROGRAM_LABELS: Record<TerminOption["program"], string> = {
  redna: "Redno usposabljanje Koda 95",
  zacetna: "Začetno usposabljanje Koda 95",
};

const PROGRAM_ORDER: TerminOption["program"][] = ["redna", "zacetna"];

type Audience = { never: boolean; wasEnrolled: boolean; enrolled: boolean };
type Channels = { email: boolean };

const AUDIENCE_GROUPS: { key: keyof Audience; status: NarocnikStatus; label: string }[] = [
  { key: "never", status: "never", label: "Ni bil prijavljen" },
  { key: "wasEnrolled", status: "was_enrolled", label: "Bil prijavljen v preteklosti" },
  { key: "enrolled", status: "enrolled", label: "Trenutno prijavljen" },
];

function AudienceGroup({
  label,
  emails,
  checked,
  onChange,
}: {
  label: string;
  emails: string[];
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <Checkbox
          labelSize="md"
          label={`${label} (${emails.length})`}
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        {emails.length > 0 ? (
          <button
            type="button"
            className="cursor-pointer text-[13px] text-placeholder hover:text-paragraph hover:underline"
            onClick={() => setIsExpanded((current) => !current)}
          >
            {isExpanded ? "Skrij e-poštne naslove" : "Prikaži e-poštne naslove"}
          </button>
        ) : null}
      </div>
      {isExpanded ? (
        <div className="mt-2 ml-6 max-h-40 overflow-y-auto rounded border border-divider bg-secondary-bg p-3">
          {emails.map((email) => (
            <Text key={email} className="text-[13px]">
              {email}
            </Text>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// A send in progress is recorded here from the moment it starts until it
// finishes, so one that stops for any reason (daily quota, closed tab, a
// failed request) shows up as "Nedokončano pošiljanje" and can be resumed
// with the same sendId — the server then skips everyone already stamped
// with it. Only one send may be unfinished at a time: a contact carries a
// single last_send_id, so a second send in between would make the first
// one's resume re-email people it had already reached.
type UnfinishedSend = {
  sendId: string;
  key: string;
  audience: Audience;
  terminSlugs: string[];
  startedAt: string;
  // Refreshed before every chunk. While recent, the send may still be
  // running (another tab, or a chunk still finishing after a reload), so
  // resuming is held back to avoid two runs emailing the same people.
  heartbeatAt: string;
};

const RUNNING_LEASE_MS = 90_000;
const LEGACY_UNFINISHED_SEND_KEY = "koda95_unfinished_send";

const UNFINISHED_SENDS_STORAGE_KEY = "koda95_unfinished_sends";
const UNFINISHED_SENDS_EVENT = "koda95-unfinished-sends";

function sendKeyFor(audience: Audience, terminSlugs: string[]): string {
  return JSON.stringify({ audience, terminSlugs: [...terminSlugs].sort() });
}

// Read as the raw string so useSyncExternalStore gets a stable snapshot
// (parsing in the snapshot would return a new array every call).
function readUnfinishedSendsRaw(): string | null {
  try {
    return window.localStorage.getItem(UNFINISHED_SENDS_STORAGE_KEY);
  } catch {
    return null;
  }
}

function parseUnfinishedSends(raw: string | null): UnfinishedSend[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UnfinishedSend[]) : [];
  } catch {
    return [];
  }
}

function subscribeUnfinishedSends(onChange: () => void) {
  window.addEventListener(UNFINISHED_SENDS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(UNFINISHED_SENDS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function updateUnfinishedSends(change: (current: UnfinishedSend[]) => UnfinishedSend[]) {
  try {
    const next = change(parseUnfinishedSends(readUnfinishedSendsRaw()));
    if (next.length > 0) {
      window.localStorage.setItem(UNFINISHED_SENDS_STORAGE_KEY, JSON.stringify(next));
    } else {
      window.localStorage.removeItem(UNFINISHED_SENDS_STORAGE_KEY);
    }
  } catch {
    // Storage unavailable (private window etc.) — resuming just isn't offered.
  }
  window.dispatchEvent(new Event(UNFINISHED_SENDS_EVENT));
}

function rememberUnfinishedSend(send: UnfinishedSend) {
  updateUnfinishedSends(() => [send]);
}

function forgetUnfinishedSend(sendId: string) {
  updateUnfinishedSends((current) => current.filter((entry) => entry.sendId !== sendId));
}

export function PosljiObvestiloPageContent({
  termini,
  narocniki,
}: {
  termini: TerminOption[];
  narocniki: NarocnikOption[];
}) {
  const router = useRouter();

  const [audience, setAudience] = useState<Audience>({
    never: true,
    wasEnrolled: true,
    enrolled: false,
  });
  const [selectedTerminIds, setSelectedTerminIds] = useState<Set<string>>(
    () => new Set(termini.map((termin) => termin.id)),
  );
  const [channels, setChannels] = useState<Channels>({ email: true });
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendResult, setSendResult] = useState<{ sent: number; failed: number } | null>(null);
  const [sendProgress, setSendProgress] = useState<{ done: number; total: number } | null>(null);
  // An interrupted send (typically the email provider's daily cap) is remembered in this
  // browser so it can be finished the next day with one click — only the
  // people it hadn't reached yet get the email.
  const unfinishedRaw = useSyncExternalStore(
    subscribeUnfinishedSends,
    readUnfinishedSendsRaw,
    () => null,
  );
  const unfinishedSends = useMemo(() => parseUnfinishedSends(unfinishedRaw), [unfinishedRaw]);
  // Ticks while a pending send's lease is active, so "Nadaljuj pošiljanje"
  // unlocks by itself once the lease runs out.
  const [now, setNow] = useState(() => Date.now());
  const hasActiveLease = unfinishedSends.some(
    (pending) => Date.now() - Date.parse(pending.heartbeatAt ?? pending.startedAt) < RUNNING_LEASE_MS,
  );
  useEffect(() => {
    if (!hasActiveLease) return;
    const interval = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(interval);
  }, [hasActiveLease]);
  // The previous version kept its unfinished send under another key, without
  // server-side stamps — nothing to resume from, so just clear it.
  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_UNFINISHED_SEND_KEY);
    } catch {
      // Storage unavailable — nothing to clean up.
    }
  }, []);

  const emailsByStatus = useMemo(() => {
    const map = new Map<NarocnikStatus, string[]>();
    for (const entry of narocniki) {
      const list = map.get(entry.status) ?? [];
      list.push(entry.email);
      map.set(entry.status, list);
    }
    return map;
  }, [narocniki]);

  const terminiByProgram = useMemo(() => {
    return PROGRAM_ORDER.map((program) => ({
      program,
      termini: termini.filter((termin) => termin.program === program),
    })).filter((group) => group.termini.length > 0);
  }, [termini]);

  const toggleProgram = (program: TerminOption["program"]) => {
    const programIds = termini.filter((termin) => termin.program === program).map((t) => t.id);
    const allProgramSelected = programIds.every((id) => selectedTerminIds.has(id));
    setSelectedTerminIds((current) => {
      const next = new Set(current);
      programIds.forEach((id) => (allProgramSelected ? next.delete(id) : next.add(id)));
      return next;
    });
  };

  const toggleTermin = (id: string) => {
    setSelectedTerminIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const hasAudience = audience.never || audience.wasEnrolled || audience.enrolled;
  const hasTermini = selectedTerminIds.size > 0;
  const hasChannel = channels.email;
  const hasUnfinished = unfinishedSends.length > 0;
  const canSend = hasAudience && hasTermini && hasChannel && !isSending && !hasUnfinished;

  const handleSend = async (resume?: UnfinishedSend) => {
    if (!resume && !canSend) return;
    setIsSending(true);
    setSendError(null);
    setSendResult(null);
    setSendProgress(null);

    const sendAudience = resume?.audience ?? audience;
    const terminSlugs = resume?.terminSlugs ?? Array.from(selectedTerminIds);
    const key = sendKeyFor(sendAudience, terminSlugs);
    // Resuming keeps the pending send's id, so nobody it already reached
    // gets the email again; otherwise this is a new send.
    const send: UnfinishedSend = resume ?? {
      sendId: crypto.randomUUID(),
      key,
      audience: sendAudience,
      terminSlugs,
      startedAt: new Date().toISOString(),
      heartbeatAt: new Date().toISOString(),
    };

    // Addresses that failed individually during this run — not retried at
    // the front of every chunk. (After a quota stop nothing is skipped, so
    // those people are retried on resume.)
    const skipIds: string[] = [];
    let sent = 0;
    let failed = 0;
    let total: number | null = null;

    const stop = (error: string, keepResumable: boolean) => {
      if (!keepResumable) forgetUnfinishedSend(send.sendId);
      setSendError(error);
      if (sent + failed > 0) setSendResult({ sent, failed });
      setIsSending(false);
    };

    // Sent as several short chunked calls rather than one long request —
    // Vercel's free-tier function timeout (60s) can't cover sending to a
    // large audience in one go at the email provider's rate limit. The
    // server always works from the front of whoever this send hasn't
    // reached yet, so there's no offset to drift.
    for (;;) {
      rememberUnfinishedSend({ ...send, heartbeatAt: new Date().toISOString() });
      let result: Awaited<ReturnType<typeof sendBulkNotificationAction>>;
      try {
        result = await sendBulkNotificationAction(sendAudience, terminSlugs, send.sendId, skipIds);
      } catch {
        stop(
          "Povezava s strežnikom je bila prekinjena. Pošiljanje lahko nadaljujete z gumbom »Nadaljuj pošiljanje« — sporočilo dobijo le tisti, ki ga še niso.",
          true,
        );
        return;
      }
      if ("error" in result) {
        stop(result.error, result.resumable);
        return;
      }
      skipIds.push(...result.failedIds);
      sent += result.sent;
      failed += result.failed;
      if (total === null) total = result.processed + result.remaining;
      setSendProgress({ done: sent + failed, total });
      if (result.processed === 0) break;
    }

    forgetUnfinishedSend(send.sendId);
    setIsSending(false);
    setSendResult({ sent, failed });
  };

  return (
    <div className="mt-12 mb-24 lg:mt-20 lg:mb-32">
      <AdminBreadcrumbs
        items={[
          { label: "Termini", href: "/admin/termini" },
          { label: "Obveščanje", href: "/admin/obvescanje" },
          { label: "Pošlji obvestilo" },
        ]}
      />
      <Heading2>Pošlji obvestilo</Heading2>
      {!isSending
        ? unfinishedSends.map((pending) => (
            <Box
              key={pending.sendId}
              className="mt-6 flex flex-col gap-4 border-notice-border bg-notice-bg sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <TextMedium className="font-semibold text-heading">Nedokončano pošiljanje</TextMedium>
                <Text className="mt-1 text-[15px]">
                  Začeto {new Date(pending.startedAt).toLocaleDateString("sl-SI")} ·{" "}
                  {pending.terminSlugs.length === 1
                    ? "1 termin"
                    : pending.terminSlugs.length === 2
                      ? "2 termina"
                      : pending.terminSlugs.length <= 4
                        ? `${pending.terminSlugs.length} termini`
                        : `${pending.terminSlugs.length} terminov`}
                  .{" "}
                  {now - Date.parse(pending.heartbeatAt ?? pending.startedAt) < RUNNING_LEASE_MS
                    ? "Pošiljanje morda še poteka (npr. v drugem zavihku) — nadaljevanje bo mogoče čez približno minuto."
                    : "Če se je ustavilo zaradi dnevne omejitve, nadaljujte naslednji dan. Sporočilo dobijo le tisti, ki ga še niso. Novo pošiljanje je mogoče, ko to dokončate ali zavržete."}
                </Text>
              </div>
              <div className="flex shrink-0 gap-3">
                <Button variant="secondary" onClick={() => forgetUnfinishedSend(pending.sendId)}>
                  Zavrzi
                </Button>
                <Button
                  variant="primary"
                  disabled={now - Date.parse(pending.heartbeatAt ?? pending.startedAt) < RUNNING_LEASE_MS}
                  onClick={() => handleSend(pending)}
                >
                  Nadaljuj pošiljanje
                </Button>
              </div>
            </Box>
          ))
        : null}

      <Heading3 className="mt-8">1. Komu</Heading3>
      <Box className="mt-4 flex flex-col bg-white">
        <div className="flex flex-col gap-4">
          {AUDIENCE_GROUPS.map((group) => (
            <AudienceGroup
              key={group.key}
              label={group.label}
              emails={emailsByStatus.get(group.status) ?? []}
              checked={audience[group.key]}
              onChange={(checked) =>
                setAudience((current) => ({ ...current, [group.key]: checked }))
              }
            />
          ))}
        </div>
      </Box>

      <Heading3 className="mt-6">2. Termini</Heading3>
      <Box className="mt-4 flex flex-col bg-white">
        <div className="flex flex-col gap-4">
          {terminiByProgram.map(({ program, termini: programTermini }) => {
            const programIds = programTermini.map((termin) => termin.id);
            const programAllSelected = programIds.every((id) => selectedTerminIds.has(id));
            return (
              <div key={program} className="flex flex-col gap-2">
                <Checkbox
                  labelSize="md"
                  label={PROGRAM_LABELS[program]}
                  checked={programAllSelected}
                  onChange={() => toggleProgram(program)}
                />
                <div className="ml-6 flex flex-col gap-2">
                  {programTermini.map((termin) => (
                    <Checkbox
                      key={termin.id}
                      label={termin.date}
                      checked={selectedTerminIds.has(termin.id)}
                      onChange={() => toggleTermin(termin.id)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Box>

      <Heading3 className="mt-6">3. Način pošiljanja</Heading3>
      <Box className="mt-4 flex flex-col bg-white">
        <div className="flex flex-col gap-3">
          <Checkbox
            labelSize="md"
            label="E-poštno sporočilo"
            checked={channels.email}
            onChange={(event) =>
              setChannels((current) => ({ ...current, email: event.target.checked }))
            }
          />
          <Checkbox
            labelSize="md"
            label="Viber (kmalu)"
            className="cursor-not-allowed opacity-50"
            checked={false}
            disabled
            onChange={() => {}}
          />
        </div>
      </Box>

      {sendError ? <Text className="mt-4 text-red-600">{sendError}</Text> : null}
      {sendResult ? (
        <Text className={`mt-4 ${sendResult.failed > 0 ? "text-amber-600" : "text-green-600"}`}>
          {sendResult.failed > 0
            ? `Poslano ${sendResult.sent} od ${sendResult.sent + sendResult.failed} e-poštnih sporočil. ${sendResult.failed} sporočil ni bilo mogoče poslati.`
            : `Uspešno poslano ${sendResult.sent} e-poštnih sporočil.`}
        </Text>
      ) : null}
      <Button
        type="button"
        variant="primary"
        className="mt-8"
        disabled={sendResult ? false : !canSend}
        onClick={sendResult ? () => router.push("/admin/obvescanje") : () => handleSend()}
      >
        {sendResult
          ? "Nazaj na Obveščanje"
          : isSending
            ? sendProgress
              ? `Pošiljam … (${sendProgress.done}/${sendProgress.total})`
              : "Pošiljam …"
            : hasUnfinished
              ? "Najprej dokončajte ali zavrzite nedokončano pošiljanje"
              : "Pošlji obvestilo"}
      </Button>
    </div>
  );
}

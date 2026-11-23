"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Heading2, Text, TextMedium } from "@/components/ui/Typography";
import { cn } from "@/lib/cn";

type Program = "vsi" | "redna" | "zacetna";

export type CalendarTermin = {
  id: string;
  program: "redna" | "zacetna";
  title: string;
  dateISO: string;
  date: string;
  timeRange?: string;
  registeredCount: number;
  capacity?: number;
  newCount: number;
};

const PROGRAM_OPTIONS: { value: Program; label: string }[] = [
  { value: "vsi", label: "Vsi termini" },
  { value: "redna", label: "Redno" },
  { value: "zacetna", label: "Začetno" },
];

const MONTH_NAMES = [
  "Januar",
  "Februar",
  "Marec",
  "April",
  "Maj",
  "Junij",
  "Julij",
  "Avgust",
  "September",
  "Oktober",
  "November",
  "December",
];

const MONTH_SHORT = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAJ",
  "JUN",
  "JUL",
  "AVG",
  "SEP",
  "OKT",
  "NOV",
  "DEC",
];

const WEEKDAY_LABELS = ["Pon", "Tor", "Sre", "Čet", "Pet", "Sob", "Ned"];

function ProgramToggle({
  program,
  onChange,
}: {
  program: Program;
  onChange: (program: Program) => void;
}) {
  return (
    <div className="flex h-11 items-center gap-1 overflow-x-auto rounded border border-divider bg-[#F0F0F0] p-1">
      {PROGRAM_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            "flex h-full shrink-0 cursor-pointer items-center rounded px-4 font-body text-[16px] font-medium whitespace-nowrap",
            program === option.value
              ? "bg-white text-heading"
              : "text-placeholder",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function toIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Calendar grid always starts on a Monday and ends on a Sunday, however
// many weeks that takes for the given month — no padding to a fixed 6 rows.
function buildMonthGrid(year: number, month: number): Date[] {
  const firstOfMonth = new Date(year, month, 1);
  const lastOfMonth = new Date(year, month + 1, 0);

  const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
  const start = new Date(year, month, 1 - startOffset);

  const endOffset = (7 - ((lastOfMonth.getDay() + 6) % 7) - 1) % 7;
  const end = new Date(year, month + 1, endOffset);

  const days: Date[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    days.push(new Date(d));
  }
  return days;
}

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="size-5 shrink-0"
    >
      <path
        d={direction === "left" ? "M15 18L9 12L15 6" : "M9 18L15 12L9 6"}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DayChip({
  termin,
  isPast,
}: {
  termin: CalendarTermin;
  isPast: boolean;
}) {
  const spots =
    termin.capacity !== undefined
      ? `${termin.registeredCount}/${termin.capacity} prijavljenih`
      : `${termin.registeredCount} prijavljenih`;
  return (
    <Link
      href={`/admin/termini/${termin.id}`}
      className={cn(
        "relative flex flex-col gap-0.5 rounded border border-transparent px-1.5 py-1 font-body text-[11px] transition-colors hover:border-[#9eb0a2] sm:text-[12px]",
        // Past termini fade to grey so the upcoming ones are what the eye
        // lands on — they're still clickable for looking up attendees.
        isPast
          ? "bg-[#ECECEC] text-placeholder hover:bg-[#E2E2E2]"
          : termin.program === "redna"
            ? "bg-primary text-white hover:bg-[#d06e1b]"
            : "bg-secondary text-paragraph hover:bg-[#5de0c0]",
      )}
    >
      {termin.newCount > 0 ? (
        <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#852600] px-1 font-body text-[10px] font-semibold text-white ring-2 ring-white">
          {termin.newCount > 99 ? "99+" : termin.newCount}
        </span>
      ) : null}
      <span className="line-clamp-2 font-medium">{termin.title}</span>
      <span className="truncate font-normal opacity-80">{spots}</span>
    </Link>
  );
}

// Slovenian plural forms (by the last two digits: 1 / 2 / 3–4 / rest).
function slPlural(count: number, one: string, two: string, few: string, other: string) {
  const lastTwo = count % 100;
  if (lastTwo === 1) return one;
  if (lastTwo === 2) return two;
  if (lastTwo === 3 || lastTwo === 4) return few;
  return other;
}

function newRegistrationsWord(count: number) {
  return slPlural(count, "nova", "novi", "nove", "novih");
}

function terminWord(count: number) {
  return slPlural(count, "termin", "termina", "termini", "terminov");
}

function ArrowCount({ count }: { count: number }) {
  return (
    <span
      aria-hidden="true"
      className="absolute -top-2 -right-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 font-body text-[11px] font-bold text-white ring-2 ring-secondary-bg"
    >
      {count}
    </span>
  );
}

function UpcomingCard({ termin }: { termin: CalendarTermin }) {
  const [, month, day] = termin.dateISO.split("-").map(Number);
  const modul = termin.title.match(/Modul (\d{4})/)?.[1];
  const percentage =
    termin.capacity !== undefined && termin.capacity > 0
      ? Math.min(
          100,
          Math.round((termin.registeredCount / termin.capacity) * 100),
        )
      : undefined;
  return (
    <Link
      href={`/admin/termini/${termin.id}`}
      className="relative flex gap-3.5 rounded-lg border border-divider bg-white p-4 transition-colors hover:border-[#9eb0a2]"
    >
      {termin.newCount > 0 ? (
        <span className="absolute -top-2 -right-2 rounded-full bg-[#852600] px-2 py-0.5 font-body text-[11px] font-bold text-white ring-2 ring-white">
          +{termin.newCount} {newRegistrationsWord(termin.newCount)}
        </span>
      ) : null}
      <div
        aria-hidden="true"
        className="w-[52px] shrink-0 self-start overflow-hidden rounded-md border border-[#E6E6E6] bg-white text-center"
      >
        <div className="bg-[#9eb0a2] py-0.5 font-body text-[11px] font-bold tracking-[0.08em] text-white">
          {MONTH_SHORT[month - 1]}
        </div>
        <div className="font-heading text-[22px] leading-[30px] font-semibold text-heading">
          {day}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <span
          className={cn(
            "inline-block rounded px-1.5 py-px font-body text-[12px] font-semibold",
            termin.program === "redna"
              ? "bg-[#FFEEDD] text-[#a3510a]"
              : "bg-[#DFF8F1] text-[#00745b]",
          )}
        >
          {termin.program === "redna" ? "Redno" : "Začetno"}
          {modul ? ` · Modul ${modul}` : ""}
        </span>
        <TextMedium className="mt-1 truncate text-[15px] font-semibold text-heading">
          {termin.date}
        </TextMedium>
        {termin.timeRange ? (
          <Text className="text-[13px] text-placeholder">
            {termin.timeRange}
          </Text>
        ) : null}
        <div className="mt-2 flex items-center gap-2">
          {percentage !== undefined ? (
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-divider">
              <div
                className="h-full rounded-full bg-[#006e5e]"
                style={{ width: `${percentage}%` }}
              />
            </div>
          ) : null}
          <Text className="shrink-0 text-[13px]">
            {termin.capacity !== undefined
              ? `${termin.registeredCount}/${termin.capacity}`
              : `${termin.registeredCount} prijavljenih`}
          </Text>
        </div>
      </div>
    </Link>
  );
}

// `todayIso` comes from the server in Slovenian time, so the server render
// and the browser agree on what "today" is (a `new Date()` here was UTC on
// the server and CET in the browser — different days around midnight).
export function AdminTerminiCalendar({
  termini,
  todayIso,
}: {
  termini: CalendarTermin[];
  todayIso: string;
}) {
  const [program, setProgram] = useState<Program>("vsi");
  const [todayYear, todayMonth] = todayIso.split("-").map(Number);
  const [viewedMonth, setViewedMonth] = useState(
    () => new Date(todayYear, todayMonth - 1, 1),
  );

  const filteredTermini =
    program === "vsi" ? termini : termini.filter((t) => t.program === program);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarTermin[]>();
    for (const termin of filteredTermini) {
      const list = map.get(termin.dateISO) ?? [];
      list.push(termin);
      map.set(termin.dateISO, list);
    }
    return map;
  }, [filteredTermini]);

  const year = viewedMonth.getFullYear();
  const month = viewedMonth.getMonth();
  const days = useMemo(() => buildMonthGrid(year, month), [year, month]);

  const goToMonth = (delta: number) =>
    setViewedMonth(new Date(year, month + delta, 1));

  // Termini are few and far between, so the month grid alone often opens
  // on an empty month. The upcoming list and the per-direction counts on the
  // month arrows exist so the admin never has to page through months
  // guessing where the next termin is.
  const upcoming = filteredTermini
    .filter((termin) => termin.dateISO >= todayIso)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const monthStartIso = toIso(new Date(year, month, 1));
  const nextMonthStartIso = toIso(new Date(year, month + 1, 1));
  const laterCount = upcoming.filter(
    (termin) => termin.dateISO >= nextMonthStartIso,
  ).length;
  const earlierCount = upcoming.filter(
    (termin) => termin.dateISO < monthStartIso,
  ).length;

  return (
    <div className="mt-24 mb-24 lg:mt-32 lg:mb-32">
      <div className="flex items-center justify-between">
        <Heading2>Termini</Heading2>
        <Link
          href="/admin/termini/dodaj"
          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded bg-primary px-[14px] py-[10px] font-body text-[16px] font-medium whitespace-nowrap text-white transition-colors hover:bg-[#d06e1b]"
        >
          <Image
            src="/plus.svg"
            alt=""
            width={14}
            height={14}
            className="size-4 shrink-0"
          />
          Dodaj termin
        </Link>
      </div>
      <div className="mt-12 flex items-baseline justify-between gap-4">
        <h3 className="font-body text-[14px] font-bold tracking-[0.04em] text-heading uppercase">
          Prihajajoči termini
        </h3>
        {upcoming.length > 0 ? (
          <Text className="text-[14px] text-placeholder">
            {`${upcoming.length} ${terminWord(upcoming.length)}`}
          </Text>
        ) : null}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {upcoming.map((termin) => (
          <UpcomingCard key={termin.id} termin={termin} />
        ))}
        <Link
          href="/admin/termini/dodaj"
          className="flex min-h-[96px] items-center justify-center gap-2 rounded-lg border border-dashed border-[#D9D9D9] font-body text-[15px] font-medium text-placeholder transition-colors hover:border-[#9eb0a2] hover:text-paragraph"
        >
          <span aria-hidden="true" className="text-[18px] leading-none">
            +
          </span>
          Dodaj termin
        </Link>
      </div>
      <div className="mt-12 flex flex-wrap items-center justify-between gap-4">
        <ProgramToggle program={program} onChange={setProgram} />
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => goToMonth(-1)}
            aria-label={
              earlierCount > 0
                ? `Prejšnji mesec (prej še ${earlierCount} ${terminWord(earlierCount)})`
                : "Prejšnji mesec"
            }
            className="relative flex size-9 cursor-pointer items-center justify-center rounded bg-paragraph text-white transition-colors hover:bg-[#36272b]"
          >
            <ChevronIcon direction="left" />
            {earlierCount > 0 ? <ArrowCount count={earlierCount} /> : null}
          </button>
          <TextMedium className="min-w-[140px] text-center">
            {MONTH_NAMES[month]} {year}
          </TextMedium>
          <button
            type="button"
            onClick={() => goToMonth(1)}
            aria-label={
              laterCount > 0
                ? `Naslednji mesec (naprej še ${laterCount} ${terminWord(laterCount)})`
                : "Naslednji mesec"
            }
            className="relative flex size-9 cursor-pointer items-center justify-center rounded bg-paragraph text-white transition-colors hover:bg-[#36272b]"
          >
            <ChevronIcon direction="right" />
            {laterCount > 0 ? <ArrowCount count={laterCount} /> : null}
          </button>
        </div>
      </div>

      <div className="mt-8 overflow-hidden rounded-lg border border-divider bg-white">
        <div className="grid grid-cols-7 border-b border-divider bg-[#9eb0a2]">
          {WEEKDAY_LABELS.map((label) => (
            <div key={label} className="px-2 py-2 text-center">
              <Text className="text-[12px] font-bold text-white sm:text-[14px]">
                {label}
              </Text>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const dateIso = toIso(day);
            const isCurrentMonth = day.getMonth() === month;
            const isPast = dateIso < todayIso;
            const isToday = dateIso === todayIso;
            const dayTermini = byDate.get(dateIso) ?? [];
            // Past days can't have a termin added. A day with room for one
            // more gets a full-cell "add" link *underneath* the real
            // content (absolute, z-0) — the date number and any chip sit
            // above it (relative, z-10), so clicking a chip still opens
            // that termin, while clicking anywhere else in the cell adds
            // a new one. Sibling links, not nested, so this stays valid
            // HTML even when a chip (its own link) is already present.
            const isAddable = !isPast && dayTermini.length < 2;

            return (
              <div
                key={dateIso}
                className={cn(
                  "group relative flex min-h-[104px] flex-col gap-1 border-r border-b border-divider p-1.5 last:border-r-0 sm:min-h-[140px] sm:p-2",
                  !isCurrentMonth && "bg-[#FAFAFA]",
                  isAddable && "hover:bg-secondary-bg",
                )}
              >
                {isAddable ? (
                  <Link
                    href={`/admin/termini/dodaj?date=${dateIso}`}
                    aria-label={`Dodaj termin ${dateIso}`}
                    className="absolute inset-0 z-0"
                  />
                ) : null}
                <div className="relative z-10 flex items-center justify-between">
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full font-body text-[12px] font-medium sm:text-[14px]",
                      isToday
                        ? "bg-paragraph text-white"
                        : isCurrentMonth
                          ? "text-heading"
                          : "text-placeholder",
                    )}
                  >
                    {day.getDate()}
                  </span>
                  {isAddable ? (
                    <span className="pointer-events-none flex size-6 items-center justify-center rounded text-placeholder opacity-0 transition-opacity group-hover:opacity-100">
                      <Image
                        src="/plus.svg"
                        alt=""
                        width={11}
                        height={11}
                        className="size-2.5"
                      />
                    </span>
                  ) : null}
                </div>
                <div className="relative z-10 flex flex-col gap-1">
                  {dayTermini.map((termin) => (
                    <DayChip key={termin.id} termin={termin} isPast={isPast} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

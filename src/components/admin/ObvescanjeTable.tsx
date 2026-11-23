"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { Eyebrow, Heading3, Text } from "@/components/ui/Typography";
import { cn } from "@/lib/cn";
import { getPaginationRange } from "@/lib/pagination";

export type ObvescanjeEnrollment =
  | { status: "enrolled"; date: string }
  | { status: "was_enrolled"; date: string }
  | { status: "never" };

export type ObvescanjeEntry = {
  id: string;
  driverName: string;
  email: string;
  phone: string;
  dateAdded: string;
  source: string;
  lastNotified: string | null;
  // Which termin slugs this contact has already been sent a bulk
  // notification about — lets a resumed send skip only the termini they've
  // actually heard of, regardless of what day that happened on.
  notifiedTerminIds: string[];
  // Id of the last bulk send that reached this contact — a resumed send
  // skips everyone already stamped with its own id.
  lastSendId: string | null;
  // Opened/clicked for the latest notification sent through Brevo — null
  // when there's no Brevo record (sent via Resend, or never notified).
  engagement: { status: "clicked" | "opened" | "not_opened"; sentAt: string } | null;
  enrollment: ObvescanjeEnrollment;
};

type SortKey = "driverName" | "enrollment" | "lastNotified" | "dateAdded";
type SortDirection = "asc" | "desc";
type StatusFilter = "all" | ObvescanjeEnrollment["status"];
type EngagementFilter = "all" | "clicked" | "opened" | "not_opened" | "never_sent";

const PAGE_SIZE_OPTIONS = [10, 50, 100];

const COLUMNS: { key: SortKey | null; label: string }[] = [
  { key: "driverName", label: "Voznik" },
  { key: "enrollment", label: "Prijava" },
  { key: "lastNotified", label: "Zadnje obvestilo" },
  { key: null, label: "Vir" },
  { key: "dateAdded", label: "Dodan" },
];

// Most actionable first when sorting by enrollment: people who've never
// signed up are who notifications are for.
const ENROLLMENT_ORDER: Record<ObvescanjeEnrollment["status"], number> = {
  never: 0,
  was_enrolled: 1,
  enrolled: 2,
};

const STATUS_TILES: { key: StatusFilter; label: string; dot?: string }[] = [
  { key: "all", label: "Vsi naročniki" },
  { key: "never", label: "Niso bili prijavljeni", dot: "#BBBBBB" },
  { key: "was_enrolled", label: "Bili prijavljeni", dot: "#E0B400" },
  { key: "enrolled", label: "Prijavljeni zdaj", dot: "#35D8B0" },
];

const ENGAGEMENT_FILTERS: { key: EngagementFilter; label: string }[] = [
  { key: "all", label: "vsi" },
  { key: "clicked", label: "kliknil" },
  { key: "opened", label: "odprl (ni kliknil)" },
  { key: "not_opened", label: "ni odprl" },
  { key: "never_sent", label: "še ni prejel" },
];

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}.${month}.${year}`;
}

function formatShortDate(iso: string): string {
  const [, month, day] = iso.slice(0, 10).split("-");
  return `${day}.${month}.`;
}

function formatMonthYear(iso: string): string {
  const [year, month] = iso.split("-");
  return `${month}.${year}`;
}

function engagementKey(row: ObvescanjeEntry): Exclude<EngagementFilter, "all"> | "unknown" {
  if (row.engagement) return row.engagement.status;
  return row.lastNotified ? "unknown" : "never_sent";
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-4 shrink-0">
      <path
        d="M4 4L12 12M12 4L4 12"
        stroke="black"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SortIcon({ direction }: { direction: SortDirection | null }) {
  return (
    <svg viewBox="0 0 10 10" fill="none" aria-hidden="true" className="size-3 shrink-0">
      <path
        d="M2 4L5 1L8 4"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={direction === "asc" ? 1 : 0.3}
      />
      <path
        d="M2 6L5 9L8 6"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={direction === "desc" ? 1 : 0.3}
      />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-4 shrink-0 text-placeholder">
      <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M14 14L11 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-5 shrink-0">
      <circle cx="4.5" cy="10" r="1.5" />
      <circle cx="10" cy="10" r="1.5" />
      <circle cx="15.5" cy="10" r="1.5" />
    </svg>
  );
}

function EnrollmentBadge({ enrollment }: { enrollment: ObvescanjeEnrollment }) {
  if (enrollment.status === "enrolled") {
    return (
      <span className="inline-flex shrink-0 items-center rounded bg-[#E5FBF5] px-2 py-1 font-body text-[12px] font-semibold text-[#00745b]">
        Prijavljen · {formatShortDate(enrollment.date)}
      </span>
    );
  }
  if (enrollment.status === "was_enrolled") {
    return (
      <span className="inline-flex shrink-0 items-center rounded bg-[#FFF4CC] px-2 py-1 font-body text-[12px] font-semibold text-[#8A6800]">
        Bil prijavljen · {formatMonthYear(enrollment.date)}
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded bg-[#F2F2F2] px-2 py-1 font-body text-[12px] font-semibold text-[#6b6b6b]">
      Ni bil prijavljen
    </span>
  );
}

// ● Kliknil (the one reliable signal) > ● Odprl (approximate — mail apps
// may preload images) > ○ Ni odprl. Dates without a Brevo record (sent via
// Resend before the switch) show just the date.
function LastNotificationCell({ row }: { row: ObvescanjeEntry }) {
  const key = engagementKey(row);
  if (key === "never_sent") {
    return <Text className="text-[13px] text-placeholder">— Še ni prejel</Text>;
  }
  const date = row.engagement?.sentAt ?? row.lastNotified ?? "";
  const label =
    key === "clicked"
      ? { text: "● Kliknil", className: "font-semibold text-[#a3510a]" }
      : key === "opened"
        ? { text: "● Odprl", className: "font-semibold text-[#00745b]" }
        : key === "not_opened"
          ? { text: "○ Ni odprl", className: "text-placeholder" }
          : null;
  return (
    <span className="font-body text-[13px] whitespace-nowrap">
      {label ? <span className={label.className}>{label.text}</span> : null}
      <span className="text-placeholder">
        {label ? " · " : ""}
        {label ? formatShortDate(date) : formatDate(date)}
      </span>
    </span>
  );
}

export function ObvescanjeTable({
  entries,
  onDelete,
  onUpdate,
}: {
  entries: ObvescanjeEntry[];
  onDelete: (id: string) => void;
  onUpdate: (
    id: string,
    input: { name: string; email: string; phone: string; source: string },
  ) => Promise<{ error?: string }>;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("dateAdded");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [engagementFilter, setEngagementFilter] = useState<EngagementFilter>("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const pendingDeleteRow = entries.find((row) => row.id === pendingDeleteId) ?? null;
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingRow = entries.find((row) => row.id === editingId) ?? null;
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editSource, setEditSource] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: entries.length,
      never: 0,
      was_enrolled: 0,
      enrolled: 0,
    };
    for (const entry of entries) counts[entry.enrollment.status] += 1;
    return counts;
  }, [entries]);

  const sources = useMemo(
    () => Array.from(new Set(entries.map((entry) => entry.source))).sort((a, b) => a.localeCompare(b, "sl")),
    [entries],
  );

  // The latest send = whoever carries the lastSendId of the most recently
  // notified contact. Open/click rates only count recipients with a Brevo
  // record, since Resend-era sends have no engagement data.
  const lastSend = useMemo(() => {
    const latest = entries
      .filter((entry) => entry.lastSendId && entry.lastNotified)
      .sort((a, b) => (b.lastNotified ?? "").localeCompare(a.lastNotified ?? ""))[0];
    if (!latest) return null;
    const recipients = entries.filter((entry) => entry.lastSendId === latest.lastSendId);
    const tracked = recipients.filter((entry) => entry.engagement);
    const opened = tracked.filter((entry) => entry.engagement?.status !== "not_opened").length;
    const clicked = tracked.filter((entry) => entry.engagement?.status === "clicked").length;
    return {
      date: latest.lastNotified as string,
      sent: recipients.length,
      tracked: tracked.length,
      openedPct: tracked.length ? Math.round((opened / tracked.length) * 100) : null,
      clickedPct: tracked.length ? Math.round((clicked / tracked.length) * 100) : null,
    };
  }, [entries]);

  const filteredRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const digits = needle.replace(/\D/g, "");
    return entries.filter((row) => {
      if (statusFilter !== "all" && row.enrollment.status !== statusFilter) return false;
      if (sourceFilter !== "all" && row.source !== sourceFilter) return false;
      if (engagementFilter !== "all" && engagementKey(row) !== engagementFilter) return false;
      if (!needle) return true;
      return (
        row.driverName.toLowerCase().includes(needle) ||
        row.email.toLowerCase().includes(needle) ||
        (digits.length >= 3 && row.phone.replace(/\D/g, "").includes(digits))
      );
    });
  }, [entries, query, statusFilter, sourceFilter, engagementFilter]);

  const sortedRows = useMemo(() => {
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      let comparison: number;
      if (sortKey === "enrollment") {
        comparison = ENROLLMENT_ORDER[a.enrollment.status] - ENROLLMENT_ORDER[b.enrollment.status];
      } else {
        comparison = (a[sortKey] ?? "").localeCompare(b[sortKey] ?? "", "sl");
      }
      return sortDirection === "asc" ? comparison : -comparison;
    });
    return copy;
  }, [filteredRows, sortKey, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const clampedPage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    const start = (clampedPage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, clampedPage, pageSize]);

  const paginationRange = useMemo(
    () => getPaginationRange(clampedPage, totalPages),
    [clampedPage, totalPages],
  );

  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
    setCurrentPage(1);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
  };

  const confirmDelete = () => {
    if (pendingDeleteId) {
      onDelete(pendingDeleteId);
    }
    setPendingDeleteId(null);
  };

  const openEdit = (row: ObvescanjeEntry) => {
    setEditingId(row.id);
    setEditName(row.driverName);
    setEditEmail(row.email);
    setEditPhone(row.phone);
    setEditSource(row.source);
    setEditError(null);
  };

  const handleSaveEdit = async () => {
    if (!editingId) return;
    setIsSavingEdit(true);
    setEditError(null);
    const result = await onUpdate(editingId, {
      name: editName,
      email: editEmail,
      phone: editPhone,
      source: editSource,
    });
    setIsSavingEdit(false);
    if (result.error) {
      setEditError(result.error);
      return;
    }
    setEditingId(null);
  };

  const selectClassName =
    "cursor-pointer rounded border border-divider bg-white px-3 py-2.5 font-body text-[15px] text-heading outline-none";

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.4fr)]">
        {STATUS_TILES.map((tile) => {
          const active = statusFilter === tile.key;
          return (
            <button
              key={tile.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setStatusFilter(tile.key);
                setCurrentPage(1);
              }}
              className={cn(
                "cursor-pointer rounded-lg border bg-white px-4 py-3.5 text-left transition-colors",
                active ? "border-2 border-paragraph px-[15px] py-[13px]" : "border-divider hover:border-[#9eb0a2]",
              )}
            >
              <span className="flex items-center gap-1.5 font-body text-[13px] text-placeholder">
                {tile.dot ? (
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: tile.dot }} />
                ) : null}
                {tile.label}
              </span>
              <span className="mt-0.5 block font-heading text-[26px] leading-[34px] font-semibold text-heading">
                {statusCounts[tile.key]}
              </span>
            </button>
          );
        })}
        <div className="col-span-2 rounded-lg border border-divider bg-white px-4 py-3.5 lg:col-span-1">
          {lastSend ? (
            <>
              <span className="block font-body text-[13px] text-placeholder">
                Zadnje obvestilo · {formatDate(lastSend.date)} · {lastSend.sent} poslanih
              </span>
              {lastSend.openedPct !== null && lastSend.clickedPct !== null ? (
                <>
                  <span className="mt-0.5 block font-heading text-[20px] leading-[30px] font-semibold text-heading">
                    {lastSend.openedPct} % odprlo · {lastSend.clickedPct} % kliknilo
                  </span>
                  <span aria-hidden="true" className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-divider">
                    <span className="bg-primary" style={{ width: `${lastSend.clickedPct}%` }} />
                    <span
                      className="bg-secondary"
                      style={{ width: `${lastSend.openedPct - lastSend.clickedPct}%` }}
                    />
                  </span>
                </>
              ) : (
                <Text className="mt-1 text-[14px] text-placeholder">
                  Odprtja so vidna za obvestila, poslana prek Brevo.
                </Text>
              )}
            </>
          ) : (
            <>
              <span className="block font-body text-[13px] text-placeholder">Zadnje obvestilo</span>
              <Text className="mt-1 text-[14px] text-placeholder">Še ni bilo poslano.</Text>
            </>
          )}
        </div>
      </div>

      <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex w-full items-center gap-2 rounded border border-divider bg-white px-[14px] py-[10px] sm:w-[340px]">
            <SearchIcon />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Išči po imenu, e-pošti ali telefonu"
              aria-label="Išči naročnike"
              className="w-full border-0 bg-transparent font-body text-[15px] text-paragraph placeholder-placeholder outline-none"
            />
          </label>
          <select
            aria-label="Zadnje obvestilo"
            value={engagementFilter}
            onChange={(event) => {
              setEngagementFilter(event.target.value as EngagementFilter);
              setCurrentPage(1);
            }}
            className={selectClassName}
          >
            {ENGAGEMENT_FILTERS.map((option) => (
              <option key={option.key} value={option.key}>
                Zadnje obvestilo: {option.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Vir"
            value={sourceFilter}
            onChange={(event) => {
              setSourceFilter(event.target.value);
              setCurrentPage(1);
            }}
            className={selectClassName}
          >
            <option value="all">Vir: vsi</option>
            {sources.map((source) => (
              <option key={source} value={source}>
                Vir: {source}
              </option>
            ))}
          </select>
        </div>
        <Text className="text-[14px] text-placeholder">Prikazanih {sortedRows.length}</Text>
      </div>

      <div className="mt-3.5 overflow-x-auto rounded-lg border border-divider bg-white">
      <table className="w-full min-w-[820px] border-collapse">
        <thead>
          <tr className="border-b border-divider bg-[#9eb0a2]">
            {COLUMNS.map((column) => (
              <th key={column.label} className="px-4 py-3.5 text-left">
                {column.key ? (
                  <button
                    type="button"
                    onClick={() => handleSort(column.key as SortKey)}
                    className="flex cursor-pointer items-center gap-1.5 text-white"
                  >
                    <Eyebrow className="text-[13px] text-white">{column.label}</Eyebrow>
                    <SortIcon direction={sortKey === column.key ? sortDirection : null} />
                  </button>
                ) : (
                  <Eyebrow className="text-[13px] text-white">{column.label}</Eyebrow>
                )}
              </th>
            ))}
            <th className="sticky right-0 bg-[#9eb0a2] px-4 py-3.5 sm:static">
              <span className="sr-only">Uredi</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {paginatedRows.map((row, index) => (
            <tr
              key={row.id}
              onClick={() => openEdit(row)}
              className={cn(
                "group cursor-pointer hover:bg-secondary-bg",
                index < paginatedRows.length - 1 && "border-b border-divider",
              )}
            >
              <td className="px-4 py-3">
                <Text className="text-[15px] font-semibold text-heading">
                  {row.driverName || "—"}
                </Text>
                <Text className="mt-px text-[13px] text-placeholder">
                  {row.email}
                  {row.phone ? ` · ${row.phone}` : ""}
                </Text>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <EnrollmentBadge enrollment={row.enrollment} />
              </td>
              <td className="px-4 py-3">
                <LastNotificationCell row={row} />
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <span className="rounded bg-[#F6F6F6] px-2 py-0.5 font-body text-[12px] text-[#666]">
                  {row.source}
                </span>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <Text className="text-[14px]">{formatDate(row.dateAdded)}</Text>
              </td>
              <td className="sticky right-0 bg-white px-4 py-3 text-right group-hover:bg-secondary-bg sm:static sm:bg-transparent">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    openEdit(row);
                  }}
                  aria-label={`Uredi ${row.driverName || row.email}`}
                  className="inline-flex cursor-pointer items-center rounded p-1 text-placeholder hover:bg-divider hover:text-paragraph"
                >
                  <MoreIcon />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {sortedRows.length === 0 ? (
        <div className="flex items-center justify-center py-16">
          <Text className="text-[14px] text-placeholder">
            {entries.length === 0 ? "Ni naročenih." : "Ni zadetkov za izbrane filtre."}
          </Text>
        </div>
      ) : null}
      </div>
      {sortedRows.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded border border-divider bg-[#F0F0F0] p-1">
            {PAGE_SIZE_OPTIONS.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => handlePageSizeChange(size)}
                className={cn(
                  "cursor-pointer rounded px-3 py-1.5 font-body text-[14px] font-medium",
                  pageSize === size ? "bg-white text-heading" : "text-placeholder",
                )}
              >
                {size}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            {paginationRange.map((page, index) =>
              page === "dots" ? (
                <span
                  key={`dots-${index}`}
                  className="flex size-8 items-center justify-center font-body text-[14px] font-medium text-placeholder"
                >
                  …
                </span>
              ) : (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={cn(
                    "flex size-8 cursor-pointer items-center justify-center rounded font-body text-[14px] font-medium",
                    page === clampedPage
                      ? "bg-paragraph text-white"
                      : "text-paragraph hover:bg-secondary-bg",
                  )}
                >
                  {page}
                </button>
              ),
            )}
          </div>
        </div>
      ) : null}
      {editingRow ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setEditingId(null)}
        >
          <div
            className="relative w-full max-w-[420px] rounded-lg border border-divider bg-white p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setEditingId(null)}
              aria-label="Zapri"
              className="absolute top-4 right-4 cursor-pointer"
            >
              <CloseIcon />
            </button>
            <Heading3>Uredi naročnika</Heading3>
            <div className="mt-6 flex flex-col gap-6">
              <Input
                label="Ime in priimek"
                placeholder="Ime in priimek"
                inputClassName="bg-secondary-bg"
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
              />
              <Input
                label="E-poštni naslov"
                placeholder="E-poštni naslov"
                type="email"
                required
                inputClassName="bg-secondary-bg"
                value={editEmail}
                onChange={(event) => setEditEmail(event.target.value)}
              />
              <PhoneInput
                label="Telefonska številka"
                inputClassName="bg-secondary-bg"
                value={editPhone}
                onChange={setEditPhone}
              />
              <Input
                label="Vir"
                placeholder="Ročno dodano"
                inputClassName="bg-secondary-bg"
                value={editSource}
                onChange={(event) => setEditSource(event.target.value)}
              />
            </div>
            {editError ? <Text className="mt-4 text-red-600">{editError}</Text> : null}
            <div className="mt-8 flex items-center justify-between">
              <Button
                type="button"
                variant="secondary"
                className="bg-white text-red-600 outline outline-1 outline-red-200 hover:bg-red-50"
                onClick={() => {
                  setPendingDeleteId(editingRow.id);
                  setEditingId(null);
                }}
              >
                Izbriši
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={editEmail.trim() === "" || isSavingEdit}
                onClick={handleSaveEdit}
              >
                {isSavingEdit ? "Shranjujem …" : "Shrani"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      {pendingDeleteRow ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setPendingDeleteId(null)}
        >
          <div
            className="relative w-full max-w-[380px] rounded-lg border border-divider bg-white p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPendingDeleteId(null)}
              aria-label="Zapri"
              className="absolute top-4 right-4 cursor-pointer"
            >
              <CloseIcon />
            </button>
            <Heading3>Izbriši vnos</Heading3>
            <Text className="mt-4">
              Ali ste prepričani, da želite izbrisati {pendingDeleteRow.driverName}? Tega
              dejanja ni mogoče razveljaviti.
            </Text>
            <Button
              type="button"
              variant="primary"
              className="mt-8 w-full justify-center"
              onClick={confirmDelete}
            >
              Izbriši
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { logout, searchDriversAction } from "@/app/(admin)/actions";
import { Container } from "@/components/ui/Container";
import { Text, TextMedium } from "@/components/ui/Typography";
import { cn } from "@/lib/cn";
import type { DriverSearchResult } from "@/lib/data/registrations";

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="size-4 shrink-0 text-placeholder"
    >
      <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M14 14L11 11"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="size-4 shrink-0"
    >
      <path
        d="M4 4L12 12M12 4L4 12"
        stroke="black"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ChartIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-5 shrink-0", className)}
    >
      <path
        d="M7.16367 10.4277V16.4576"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
      <path
        d="M12.0006 7.54297V16.4581"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
      <path
        d="M16.8365 13.6143V16.4577"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
        strokeLinejoin="round"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M21.25 21.25L21.25 2.75L2.75 2.75L2.75 21.25L21.25 21.25Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function UploadIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-5 shrink-0", className)}
    >
      <path
        d="M12 15.5V4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.5 8.5L12 4L16.5 8.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.75 15.5V17.25C4.75 18.9069 6.09315 20.25 7.75 20.25H16.25C17.9069 20.25 19.25 18.9069 19.25 17.25V15.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BellIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-5 shrink-0", className)}
    >
      <path
        d="M5.81186 8.93778C5.81186 5.52036 8.58222 2.75 11.9996 2.75C15.417 2.75 18.1874 5.52036 18.1874 8.93777V13.5184L19.8 17.8572H4.19922L5.81186 13.5184V8.93778Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M15.1673 17.8574V18.0834C15.1673 19.8323 13.7496 21.2501 12.0007 21.2501C10.2517 21.2501 8.83398 19.8323 8.83398 18.0834V17.8574"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("size-5 shrink-0", className)}
    >
      <rect
        x="3"
        y="5"
        width="18"
        height="16"
        rx="1"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M3 10H21M8 3V7M16 3V7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Labelled sections instead of bare icons: a bell/chart/upload glyph alone
// didn't say where it led (and sat right next to logout, inviting misclicks).
// Termini is listed too — before, only the logo led back to it.
const NAV_ITEMS = [
  { href: "/admin/termini", label: "Termini", Icon: CalendarIcon },
  { href: "/admin/obvescanje", label: "Obveščanje", Icon: BellIcon },
  { href: "/admin/statistika", label: "Statistika", Icon: ChartIcon },
  { href: "/admin/uvoz", label: "Uvoz", Icon: UploadIcon },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav() {
  const [search, setSearch] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [results, setResults] = useState<DriverSearchResult[]>([]);
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === "/prijava";

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) return;
    const timeout = setTimeout(() => {
      searchDriversAction(trimmed).then(setResults);
    }, 250);
    return () => clearTimeout(timeout);
  }, [search]);

  const visibleResults = search.trim() ? results : [];

  const handleSelect = (terminId: string, driverId: string) => {
    setSearch("");
    setIsFocused(false);
    setIsMobileSearchOpen(false);
    router.push(`/admin/termini/${terminId}/vozniki/${driverId}`);
  };

  const searchResultsDropdown =
    isFocused && search.trim() ? (
      <div className="absolute top-full right-0 left-0 z-50 mt-2 max-h-80 overflow-y-auto rounded border border-divider bg-white shadow-lg lg:right-0 lg:left-auto lg:w-80">
        {visibleResults.length > 0 ? (
          visibleResults.map(({ driver, terminId, terminTitle }) => (
            <button
              key={`${terminId}-${driver.id}`}
              type="button"
              onClick={() => handleSelect(terminId, driver.id)}
              className="flex w-full cursor-pointer flex-col items-start gap-0.5 border-b border-divider px-4 py-3 text-left last:border-b-0 hover:bg-secondary-bg"
            >
              <TextMedium className="text-[14px]">
                {driver.driverName}
              </TextMedium>
              <Text className="text-[12px] text-placeholder">
                {terminTitle}
              </Text>
            </button>
          ))
        ) : (
          <div className="px-4 py-3">
            <Text className="text-[14px] text-placeholder">Ni zadetkov</Text>
          </div>
        )}
      </div>
    ) : null;

  const searchField = (className: string, inputClassName: string, autoFocus = false) => (
    <label
      className={cn(
        "relative items-center gap-2 rounded border border-divider bg-secondary-bg px-[14px] py-[10px]",
        className,
      )}
    >
      <SearchIcon />
      <input
        type="search"
        value={search}
        autoFocus={autoFocus}
        onChange={(e) => setSearch(e.target.value)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setTimeout(() => setIsFocused(false), 150)}
        placeholder="Išči voznike"
        className={cn(
          "border-0 bg-transparent font-body text-[16px] text-paragraph placeholder-placeholder outline-none [&::-webkit-search-cancel-button]:hidden",
          inputClassName,
        )}
      />
      <button
        type="button"
        onClick={() => setSearch("")}
        tabIndex={search ? 0 : -1}
        className={search ? "cursor-pointer" : "invisible"}
      >
        <ClearIcon />
      </button>
      {searchResultsDropdown}
    </label>
  );

  if (isLoginPage) {
    return (
      <div className="w-screen border-b border-divider bg-white ml-[calc(50%-50vw)] mr-[calc(50%-50vw)]">
        <Container className="flex items-center justify-center py-6">
          <Image
            src="/logo.png"
            alt="Tahografi Cuderman"
            width={266}
            height={100}
            className="h-12 w-auto"
            priority
          />
        </Container>
      </div>
    );
  }

  // Two rows: the top bar keeps only identity + global tools (logo, driver
  // search, logout), and the sections get their own full-width tab row
  // underneath. On phones the tabs stay visible (horizontally scrollable)
  // instead of hiding behind a hamburger, so switching section is one tap.
  return (
    <div className="w-screen bg-white ml-[calc(50%-50vw)] mr-[calc(50%-50vw)]">
      <div className="border-b border-divider">
        <Container className="flex items-center justify-between py-4 lg:py-5">
          <Link href="/admin/termini" className="shrink-0">
            <Image
              src="/logo.png"
              alt="Tahografi Cuderman"
              width={266}
              height={100}
              className="h-9 w-auto lg:h-11"
              priority
            />
          </Link>
          <div className="flex items-center gap-4 lg:gap-5">
            {searchField("hidden lg:flex", "w-64")}
            <button
              type="button"
              aria-label="Išči voznike"
              aria-expanded={isMobileSearchOpen}
              onClick={() => setIsMobileSearchOpen((value) => !value)}
              className="flex cursor-pointer items-center text-paragraph lg:hidden"
            >
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-5 shrink-0">
                <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M14 14L11 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
            <form action={logout}>
              <button
                type="submit"
                aria-label="Odjava"
                className="flex cursor-pointer items-center gap-1.5 font-body text-[15px] text-placeholder transition-colors hover:text-paragraph lg:border-l lg:border-divider lg:pl-5"
              >
                <Image
                  src="/Logout.svg"
                  alt=""
                  width={18}
                  height={18}
                  className="size-5 shrink-0 opacity-60 lg:size-[18px]"
                />
                <span className="hidden lg:inline">Odjava</span>
              </button>
            </form>
          </div>
        </Container>
        {isMobileSearchOpen ? (
          <div className="border-t border-divider px-4 py-3 lg:hidden">
            {searchField("flex", "w-full", true)}
          </div>
        ) : null}
      </div>
      <div className="border-b border-divider">
        <Container>
          <nav
            aria-label="Admin"
            className="-mx-2 flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {NAV_ITEMS.map(({ href, label, Icon }) => {
              const active = isActive(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex shrink-0 items-center gap-2 border-b-2 px-2 pt-3.5 pb-3 font-body text-[15px] font-medium whitespace-nowrap transition-colors sm:px-3",
                    active
                      ? "border-primary text-heading"
                      : "border-transparent text-[#6b5d60] hover:text-heading",
                  )}
                >
                  <Icon className="hidden size-[18px] sm:block" />
                  {label}
                </Link>
              );
            })}
          </nav>
        </Container>
      </div>
    </div>
  );
}

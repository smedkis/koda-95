"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

// December-only fun for the admin: a short snowfall, and Santa peeking up
// from the bottom-right corner with a "Ho ho ho!" every time a page opens (keyed on the path,
// so client-side navigation replays it). Purely decorative: never blocks
// clicks, fades out after a few seconds, and is skipped entirely for people
// who ask their OS for reduced motion. Only shows in December.

const FLAKE_COUNT = 42;
const FLAKES = ["❄", "❅", "❆", "•"];

// Deterministic pseudo-random so server and client render the same flakes.
function seeded(seed: number) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

const random = seeded(1225);
const flakes = Array.from({ length: FLAKE_COUNT }, (_, index) => ({
  index,
  char: FLAKES[Math.floor(random() * FLAKES.length)],
  left: random() * 100,
  size: 10 + random() * 16,
  delay: random() * 2.5,
  duration: 4 + random() * 3,
  drift: (random() - 0.5) * 80,
  opacity: 0.45 + random() * 0.5,
}));

const CSS = `
.k95-fun{position:fixed;inset:0;pointer-events:none;z-index:60;overflow:hidden;animation:k95-fun-out 9s ease-in forwards}
.k95-flake{position:absolute;top:-6vh;color:#9eb0a2;text-shadow:0 0 2px #fff;animation-name:k95-fall;animation-timing-function:linear;animation-fill-mode:forwards;will-change:transform}
.k95-peek{position:absolute;right:28px;bottom:0;transform:translateY(110%);animation:k95-peek 5.2s cubic-bezier(.34,1.56,.64,1) 1s forwards}
.k95-santa{display:block;font-size:64px;line-height:1;transform-origin:50% 100%;animation:k95-wave .5s ease-in-out 2s 4 alternate}
.k95-bubble{position:absolute;right:62px;bottom:58px;padding:6px 12px;border-radius:14px 14px 4px 14px;background:#fff;color:#402e32;font:600 14px/1.2 system-ui,sans-serif;white-space:nowrap;box-shadow:0 4px 14px rgba(64,46,50,.18);opacity:0;animation:k95-bubble 2.6s ease 2s forwards}
@keyframes k95-fall{to{transform:translate(var(--drift),112vh) rotate(220deg)}}
@keyframes k95-peek{0%{transform:translateY(110%)}22%,78%{transform:translateY(28%)}100%{transform:translateY(110%)}}
@keyframes k95-wave{from{transform:rotate(-8deg)}to{transform:rotate(8deg)}}
@keyframes k95-bubble{0%{opacity:0;transform:translateY(6px) scale(.9)}15%,80%{opacity:1;transform:none}100%{opacity:0}}
@keyframes k95-fun-out{0%,80%{opacity:1}100%{opacity:0;visibility:hidden}}
@media (prefers-reduced-motion:reduce){.k95-fun{display:none}}
`;

function Snowfall() {
  return (
    <div className="k95-fun" aria-hidden="true">
      <style>{CSS}</style>
      {flakes.map((flake) => (
        <span
          key={flake.index}
          className="k95-flake"
          style={
            {
              left: `${flake.left}%`,
              fontSize: `${flake.size}px`,
              opacity: flake.opacity,
              animationDelay: `${flake.delay}s`,
              animationDuration: `${flake.duration}s`,
              "--drift": `${flake.drift}px`,
            } as React.CSSProperties
          }
        >
          {flake.char}
        </span>
      ))}
      <div className="k95-peek">
        <span className="k95-bubble">Ho ho ho! 🎄</span>
        <span className="k95-santa">🎅</span>
      </div>
    </div>
  );
}

// Checked in the browser (Slovenian time), not on the server: some admin
// pages are prerendered at build time, where a server-side check would be
// frozen to the month of the deploy. The server snapshot is "not December",
// so nothing renders until the client knows the date.
function subscribeNever() {
  return () => {};
}

function isDecemberNow(): boolean {
  const month = new Intl.DateTimeFormat("en", {
    timeZone: "Europe/Ljubljana",
    month: "numeric",
  }).format(new Date());
  return month === "12";
}

export function DecemberFun() {
  const pathname = usePathname();
  const december = useSyncExternalStore(subscribeNever, isDecemberNow, () => false);
  return december ? <Snowfall key={pathname} /> : null;
}

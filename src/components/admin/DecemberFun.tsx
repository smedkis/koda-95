"use client";

import { usePathname } from "next/navigation";

// December-only fun for the admin: a short snowfall and Santa's sleigh
// crossing the top of the screen right-to-left (the reindeer emoji face left) every time a page opens (keyed on the path,
// so client-side navigation replays it). Purely decorative: never blocks
// clicks, fades out after a few seconds, and is skipped entirely for people
// who ask their OS for reduced motion. Only mounted in December — see the
// admin layout.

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
.k95-sleigh{position:absolute;top:84px;left:0;font-size:34px;white-space:nowrap;animation:k95-sleigh 6.5s cubic-bezier(.45,.05,.55,.95) .6s forwards;transform:translateX(115vw)}
.k95-sleigh span{display:inline-block;animation:k95-bob .9s ease-in-out infinite alternate}
@keyframes k95-fall{to{transform:translate(var(--drift),112vh) rotate(220deg)}}
@keyframes k95-sleigh{0%{transform:translateX(115vw) translateY(0)}50%{transform:translateX(40vw) translateY(-14px)}100%{transform:translateX(-40vw) translateY(6px)}}
@keyframes k95-bob{to{transform:translateY(-4px)}}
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
      <div className="k95-sleigh">
        <span>🦌</span> <span style={{ animationDelay: ".2s" }}>🦌</span>{" "}
        <span style={{ animationDelay: ".4s" }}>🛷</span>
        <span style={{ animationDelay: ".1s" }}>🎅</span>
      </div>
    </div>
  );
}

export function DecemberFun() {
  const pathname = usePathname();
  return <Snowfall key={pathname} />;
}

"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/**
 * 1. Number Odometer — animates real numeric values smoothly at 60 FPS.
 *    Always exposes the exact final number to screen readers.
 */
export function NumberOdometer({
  value,
  suffix = "",
  prefix = "",
  durationMs = 620,
  className,
}: {
  value: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = React.useState(reduced ? value : 0);
  const prevRef = React.useRef(reduced ? value : 0);

  React.useEffect(() => {
    if (reduced) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }
    const start = prevRef.current;
    const diff = value - start;
    if (diff === 0) return;

    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(start + diff * eased));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs, reduced]);

  return (
    <span className={cn("tabular-nums-clean", className)} aria-label={`${prefix}${value}${suffix}`}>
      <span aria-hidden="true">
        {prefix}
        {display}
        {suffix}
      </span>
    </span>
  );
}

/**
 * 2. Text Decode — subtle calm character reveal for headings / JARVIS labels.
 *    Full final text stays immediately readable to screen readers.
 */
export function TextDecode({
  text,
  className,
  durationMs = 420,
}: {
  text: string;
  className?: string;
  durationMs?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const [revealed, setRevealed] = React.useState(text);

  React.useEffect(() => {
    if (reduced || !text) {
      setRevealed(text);
      return;
    }
    const glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const settled = Math.floor(progress * text.length);
      if (progress >= 1) {
        setRevealed(text);
        return;
      }
      let out = text.slice(0, settled);
      const nextChunk = Math.min(text.length, settled + 3);
      for (let i = settled; i < nextChunk; i++) {
        const ch = text[i]!;
        out += ch === " " || ch === "," || ch === "." ? ch : glyphs[(i * 7 + Math.floor(now / 40)) % glyphs.length]!;
      }
      setRevealed(out + text.slice(nextChunk));
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, durationMs, reduced]);

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{revealed}</span>
    </span>
  );
}

/**
 * 3. Checkmark Draw — crisp SVG draw animation ONLY after backend confirmation.
 */
export function CheckmarkDraw({
  className,
  size = 16,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("checkmark-draw text-success shrink-0", className)}
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

/**
 * 4. Delete Collapse — smoothly collapses height & opacity ONLY after server confirms delete.
 */
export function CollapsibleDeleteItem({
  collapsing,
  children,
  className,
}: {
  collapsing: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn("collapse-item", className)}
      data-collapsing={collapsing ? "true" : "false"}
    >
      <div className="collapse-inner">{children}</div>
    </div>
  );
}

/**
 * 5. Swipe Action Row — progressive-enhancement touch swipe with ALWAYS-visible buttons.
 */
export function SwipeActionRow({
  children,
  actions,
  className,
}: {
  children: React.ReactNode;
  actions: React.ReactNode;
  className?: string;
}) {
  const startXRef = React.useRef<number | null>(null);
  const [offsetX, setOffsetX] = React.useState(0);

  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-md)]", className)}>
      <div
        onTouchStart={(e) => {
          startXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchMove={(e) => {
          if (startXRef.current === null) return;
          const dx = (e.touches[0]?.clientX ?? startXRef.current) - startXRef.current;
          if (dx < 0 && dx > -96) setOffsetX(dx);
          else if (dx > 0) setOffsetX(0);
        }}
        onTouchEnd={() => {
          setOffsetX((prev) => (prev < -48 ? -72 : 0));
          startXRef.current = null;
        }}
        style={{
          transform: offsetX !== 0 ? `translateX(${offsetX}px)` : undefined,
          transition: startXRef.current === null ? "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)" : "none",
        }}
        className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface"
      >
        <div className="min-w-0 flex-1">{children}</div>
        <div className="flex items-center gap-1.5 shrink-0">{actions}</div>
      </div>
    </div>
  );
}

/**
 * 6. Avatar Fan-Out — restrained identity fan-out using real profile/account avatars only.
 */
export function AvatarFanOut({
  identities,
}: {
  identities: { label: string; initials: string; imageUrl?: string | null }[];
}) {
  if (identities.length === 0) return null;
  return (
    <div className="avatar-fan" aria-label="Connected identities">
      {identities.map((id) => (
        <span
          key={id.label}
          title={id.label}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface bg-emerald-soft text-[11px] font-semibold text-emerald shadow-xs overflow-hidden"
        >
          {id.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={id.imageUrl} alt={id.label} className="h-full w-full object-cover" />
          ) : (
            id.initials
          )}
        </span>
      ))}
    </div>
  );
}

/**
 * 7. Depth Carousel — smooth horizontal scroll-snap shelf with desktop prev/next buttons.
 */
export function DepthCarousel({
  children,
  label,
  className,
}: {
  children: React.ReactNode;
  label: string;
  className?: string;
}) {
  const scrollerRef = React.useRef<HTMLDivElement | null>(null);

  const scrollBy = (dir: -1 | 1) => {
    scrollerRef.current?.scrollBy({ left: dir * 280, behavior: "smooth" });
  };

  return (
    <div className={cn("relative space-y-2.5", className)}>
      <div className="hidden sm:flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => scrollBy(-1)}
          aria-label={`Scroll ${label} left`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink-secondary hover:border-sage hover:text-ink transition-colors cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => scrollBy(1)}
          aria-label={`Scroll ${label} right`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-ink-secondary hover:border-sage hover:text-ink transition-colors cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div ref={scrollerRef} role="region" aria-label={label} className="depth-carousel">
        {children}
      </div>
    </div>
  );
}

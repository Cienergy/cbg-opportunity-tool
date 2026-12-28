import { useEffect, type ReactNode } from "react";
import { ChevronLeft, PanelLeftOpen, X } from "lucide-react";
import { SCAN_FIT_COLORS } from "../lib/scanLocations";
import { cn } from "../lib/utils";

/** Frosted surface for panels that float over a map. */
export const glass =
  "border border-line/85 bg-card/95 shadow-[0_10px_30px_rgba(20,36,26,0.10)] backdrop-blur-md";

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("text-[10px] font-semibold uppercase tracking-[0.14em] text-muted", className)}>
      {children}
    </span>
  );
}

/** Full-bleed map area under the sticky header; panels float inside it. */
export function MapStage({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cn(
        "relative -mx-3 -mt-4 h-[60dvh] min-h-[420px] overflow-hidden border-b border-line/60 bg-canvas sm:-mx-4 sm:-mt-5 md:-mx-6 md:h-[calc(100dvh-var(--desk-header,78px))] md:min-h-[560px] lg:-mx-8",
        className
      )}
    >
      {children}
    </section>
  );
}

export type Kpi = { label: string; value: ReactNode; hint?: ReactNode; title?: string };

export function KpiStrip({ items, className }: { items: Kpi[]; className?: string }) {
  return (
    <div
      className={cn(
        "absolute inset-x-3 top-3 z-20 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:pointer-events-none",
        className
      )}
    >
      {items.map((k) => (
        <div
          key={k.label}
          title={k.title}
          className={cn("pointer-events-auto flex shrink-0 flex-col rounded-full px-3.5 py-1.5", glass)}
        >
          <span className="whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted">
            {k.label}
          </span>
          <span className="whitespace-nowrap text-sm font-semibold tabular text-navy">
            {k.value}
            {k.hint ? <span className="ml-1 text-[11px] font-medium text-muted">{k.hint}</span> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

export function PanelSection({
  title,
  action,
  children,
  className,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("border-b border-line/70 px-4 py-3.5 last:border-b-0", className)}>
      {title || action ? (
        <div className="mb-2 flex items-center justify-between gap-2">
          {title ? <Eyebrow>{title}</Eyebrow> : <span />}
          {action}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/**
 * Left panel: docked over the map on laptops, a bottom sheet on phones.
 * Closed, it leaves a small button to reopen it.
 */
export function MapDrawer({
  open,
  onOpenChange,
  title,
  triggerLabel,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  triggerLabel: string;
  children: ReactNode;
}) {
  if (!open) {
    return (
      <button
        type="button"
        aria-label={`Show ${title.toLowerCase()} panel`}
        title={triggerLabel}
        onClick={() => onOpenChange(true)}
        className={cn(
          "absolute bottom-3 left-3 z-20 inline-flex max-w-[70%] items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-navy transition hover:border-leaf/50 lg:bottom-auto lg:top-3 lg:h-11 lg:w-11 lg:justify-center lg:rounded-xl lg:px-0",
          glass
        )}
      >
        <PanelLeftOpen className="h-4 w-4 shrink-0 text-leaf" />
        <span className="truncate lg:hidden">{triggerLabel}</span>
      </button>
    );
  }
  return (
    <aside
      aria-label={title}
      className={cn(
        "animate-rise fixed inset-x-0 bottom-0 z-50 flex max-h-[60dvh] flex-col overflow-hidden rounded-t-3xl lg:absolute lg:inset-x-auto lg:bottom-3 lg:left-3 lg:top-3 lg:z-20 lg:max-h-none lg:w-[340px] lg:rounded-2xl",
        glass
      )}
    >
      <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-line lg:hidden" aria-hidden />
      <div className="flex shrink-0 items-center justify-between px-4 pt-3 pb-1">
        <Eyebrow>{title}</Eyebrow>
        <button
          type="button"
          aria-label={`Hide ${title.toLowerCase()} panel`}
          onClick={() => onOpenChange(false)}
          className="grid h-7 w-7 place-items-center rounded-lg border border-line bg-white text-muted hover:text-navy"
        >
          <X className="h-4 w-4 lg:hidden" />
          <ChevronLeft className="hidden h-4 w-4 lg:block" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </aside>
  );
}

/** Right-hand detail panel for whatever was clicked; a bottom sheet on phones. */
export function MapInspector({
  open,
  onClose,
  eyebrow,
  title,
  meta,
  lead,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  eyebrow: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  lead?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <aside
      aria-label="Details"
      className={cn(
        "animate-rise fixed inset-x-0 bottom-0 z-50 flex max-h-[60dvh] flex-col overflow-hidden rounded-t-3xl lg:absolute lg:inset-x-auto lg:bottom-3 lg:right-3 lg:top-[68px] lg:z-20 lg:max-h-none lg:w-[360px] lg:rounded-2xl",
        glass
      )}
    >
      <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-line lg:hidden" aria-hidden />
      <div className="shrink-0 border-b border-line/70 px-4 pt-3 pb-3.5">
        <div className="flex items-center justify-between gap-2">
          <Eyebrow>{eyebrow}</Eyebrow>
          <button
            type="button"
            aria-label="Close details"
            onClick={onClose}
            className="grid h-7 w-7 place-items-center rounded-lg border border-line bg-white text-muted hover:text-navy"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-1.5 flex items-center gap-3">
          {lead}
          <div className="min-w-0">
            <h2 className="truncate font-display text-2xl font-semibold tracking-tight text-navy">{title}</h2>
            {meta ? <div className="text-xs text-muted">{meta}</div> : null}
          </div>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      {footer ? <div className="flex shrink-0 gap-2 border-t border-line/70 px-4 py-3">{footer}</div> : null}
    </aside>
  );
}

export function MapLegend({
  items,
  className,
}: {
  items: { label: string; swatch: ReactNode }[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute bottom-3 z-10 hidden flex-wrap items-center gap-x-3.5 gap-y-1 rounded-full px-3.5 py-1.5 text-[11px] text-muted lg:flex",
        glass,
        className
      )}
    >
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          {item.swatch}
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function StatTile({ label, value, unit }: { label: string; value: ReactNode; unit?: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-white/80 px-3 py-2.5">
      <Eyebrow className="tracking-[0.12em]">{label}</Eyebrow>
      <div className="mt-1 text-lg font-semibold tabular text-navy">{value}</div>
      {unit ? <div className="text-[11px] text-muted">{unit}</div> : null}
    </div>
  );
}

export function BarRow({ label, value, max, suffix }: { label: string; value: number; max: number; suffix?: string }) {
  const width = max > 0 ? Math.max(2, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="grid grid-cols-[104px_1fr_64px] items-center gap-2 text-[12.5px]">
      <span className="truncate text-navy">{label}</span>
      <span className="h-2 overflow-hidden rounded-full bg-mist">
        <span className="block h-full rounded-full bg-leaf" style={{ width: `${width}%` }} />
      </span>
      <span className="text-right tabular text-navy">
        {value.toFixed(1)}
        {suffix ? <span className="text-muted"> {suffix}</span> : null}
      </span>
    </div>
  );
}

export function ScoreRing({ score, band }: { score: number; band: "high" | "med" | "low" }) {
  const r = 23;
  const circ = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 54 54" className="h-[54px] w-[54px] shrink-0" role="img" aria-label={`Score ${score}`}>
      <circle cx={27} cy={27} r={r} fill="none" stroke="#d4e4dc" strokeWidth={6} />
      <circle
        cx={27}
        cy={27}
        r={r}
        fill="none"
        stroke={SCAN_FIT_COLORS[band]}
        strokeWidth={6}
        strokeLinecap="round"
        strokeDasharray={`${(Math.max(0, Math.min(100, score)) / 100) * circ} ${circ}`}
        transform="rotate(-90 27 27)"
      />
      <text x={27} y={32} textAnchor="middle" fontSize={15} fontWeight={600} fill="#14241a">
        {score}
      </text>
    </svg>
  );
}

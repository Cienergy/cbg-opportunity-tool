import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { MapPinned } from "lucide-react";
import { locationHref, type SelectedSite } from "../lib/SiteContext";
import { cn, fmt } from "../lib/utils";
import { Button } from "./ui";

const EARTH_R = 6378137;
const MINI_W = 240;
const MINI_H = 160;

function mercator(lat: number, lon: number) {
  const x = (lon * Math.PI * EARTH_R) / 180;
  const y = EARTH_R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return { x, y };
}

/** Static Esri grey basemap around the catchment, with the ring drawn on top. */
export function SiteMiniMap({
  lat,
  lon,
  radiusKm,
  className,
}: {
  lat: number;
  lon: number;
  radiusKm: number;
  className?: string;
}) {
  const c = mercator(lat, lon);
  // Mercator stretches distance by 1/cos(lat), so the ring radius is scaled to match.
  const rM = (radiusKm * 1000) / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const halfH = rM * 1.35;
  const halfW = halfH * (MINI_W / MINI_H);
  const bbox = [c.x - halfW, c.y - halfH, c.x + halfW, c.y + halfH].map((v) => Math.round(v)).join(",");
  const exportUrl = (service: string) =>
    `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${service}/MapServer/export?bbox=${bbox}&bboxSR=3857&imageSR=3857&size=${MINI_W * 2},${MINI_H * 2}&format=png32&transparent=true&f=image`;
  const rPx = (rM / (halfH * 2)) * MINI_H;
  return (
    <div
      className={cn("relative shrink-0 overflow-hidden rounded-xl border border-line/80 bg-mist", className)}
      style={{ width: MINI_W, height: MINI_H }}
    >
      <img src={exportUrl("World_Light_Gray_Base")} alt="" width={MINI_W} height={MINI_H} className="absolute inset-0 h-full w-full object-cover" />
      <svg
        viewBox={`0 0 ${MINI_W} ${MINI_H}`}
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        aria-hidden
      >
        <circle
          cx={MINI_W / 2}
          cy={MINI_H / 2}
          r={rPx}
          fill="rgba(61,122,85,0.12)"
          stroke="#2f5d42"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
        <circle cx={MINI_W / 2} cy={MINI_H / 2} r={5} fill="#14241a" stroke="#fff" strokeWidth={2} />
      </svg>
      <img
        src={exportUrl("World_Light_Gray_Reference")}
        alt=""
        width={MINI_W}
        height={MINI_H}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
      />
      <span className="absolute bottom-1.5 left-1.5 rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-navy">
        {radiusKm} km
      </span>
    </div>
  );
}

/** Page header for pages that follow the pinned location. */
export function SiteBand({
  site,
  eyebrow,
  title,
  facts,
  actions,
  children,
}: {
  site: SelectedSite;
  eyebrow: string;
  title: string;
  facts: ReactNode[];
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="animate-rise flex flex-col gap-4 rounded-3xl border border-line/80 bg-card/90 p-3 shadow-[0_1px_0_rgba(20,36,26,0.04)] sm:flex-row sm:items-stretch">
      <Link to={locationHref(site)} aria-label={`Open ${site.label} in Location Suitability`} className="block self-stretch sm:self-start">
        <SiteMiniMap lat={site.lat} lon={site.lon} radiusKm={site.radiusKm} className="max-sm:!h-[120px] max-sm:!w-full" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 px-1 sm:py-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-leaf">{eyebrow}</div>
            <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-navy">{title}</h1>
            <p className="mt-1 text-sm text-navy">
              <span className="font-semibold">{site.label}</span>
              <span className="text-muted">
                {" · "}
                {site.district}, {site.state}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">{actions}</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {facts.filter(Boolean).map((fact, i) => (
            <span key={i} className="rounded-full border border-line/80 bg-white/70 px-2.5 py-1 text-xs text-navy">
              {fact}
            </span>
          ))}
          <Link to={locationHref(site)} className="ml-1 text-xs font-semibold text-leaf hover:underline">
            Change location
          </Link>
        </div>
        {children}
      </div>
    </header>
  );
}

export function NoSiteState({ page }: { page: string }) {
  return (
    <div className="animate-rise mx-auto max-w-lg rounded-3xl border border-line/80 bg-card/90 p-6 text-center">
      <MapPinned className="mx-auto h-7 w-7 text-leaf" />
      <h1 className="mt-2 font-display text-2xl font-semibold text-navy">Pin a location first</h1>
      <p className="mt-1 text-sm text-muted">{page} reads the pinned catchment and the Technology Selection mix.</p>
      <div className="mt-4 flex justify-center gap-2">
        <Link to="/suitability/feedstock">
          <Button variant="primary" className="rounded-full bg-navy hover:bg-navy-2">
            Open Location Suitability
          </Button>
        </Link>
        <Link to="/scan">
          <Button variant="secondary" className="rounded-full">
            Optimizer
          </Button>
        </Link>
      </div>
    </div>
  );
}

export type Tile = { label: string; value: ReactNode; hint?: ReactNode; tone?: "good" | "warn" | "plain" };

export function KpiTiles({ items, className }: { items: Tile[]; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-2.5 md:grid-cols-3", items.length >= 5 ? "xl:grid-cols-6" : "lg:grid-cols-4", className)}>
      {items.map((t) => (
        <div
          key={t.label}
          className={cn(
            "relative overflow-hidden rounded-2xl border border-line/80 bg-card/90 px-3.5 py-3",
            t.tone === "good" && "border-invest/30",
            t.tone === "warn" && "border-watch/40"
          )}
        >
          <span
            aria-hidden
            className={cn(
              "absolute inset-x-0 top-0 h-[3px]",
              t.tone === "good" ? "bg-invest" : t.tone === "warn" ? "bg-watch" : "bg-leaf/50"
            )}
          />
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{t.label}</div>
          <div className="mt-1 text-lg font-semibold tabular tracking-tight text-navy sm:text-xl">{t.value}</div>
          {t.hint ? <div className="mt-0.5 text-[11px] text-muted">{t.hint}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-line/80 bg-card/90 shadow-[0_1px_0_rgba(20,36,26,0.04)]", className)}>
      <div className="flex items-start justify-between gap-3 px-4 pt-3.5">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-navy">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      <div className="p-4 pt-3">{children}</div>
    </section>
  );
}

/** Ranked horizontal bars; rows past `limit` fold into one "Other" bar. */
export function BarList({
  rows,
  format,
  limit = 8,
  color = "#3d7a55",
}: {
  rows: { label: string; value: number; hint?: string }[];
  format: (v: number) => string;
  limit?: number;
  color?: string;
}) {
  const sorted = [...rows].filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const head = sorted.slice(0, limit);
  const rest = sorted.slice(limit);
  if (rest.length) head.push({ label: `Other ${rest.length}`, value: rest.reduce((s, r) => s + r.value, 0), hint: rest.map((r) => r.label).join(", ") });
  const max = Math.max(...head.map((r) => r.value), 1);
  const total = sorted.reduce((s, r) => s + r.value, 0);
  return (
    <ul className="space-y-2">
      {head.map((r) => (
        <li key={r.label} title={r.hint} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 text-[12.5px]">
          <span className="truncate text-navy">{r.label}</span>
          <span className="tabular text-navy">
            {format(r.value)}
            <span className="ml-1.5 text-[11px] text-muted">{fmt((r.value / total) * 100, 0)}%</span>
          </span>
          <span className="col-span-2 mt-1 h-2 overflow-hidden rounded-full bg-mist">
            <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export type WaterfallStep = { label: string; value: number; kind?: "in" | "out" | "total" };

/** Horizontal waterfall: income steps up, costs step down, totals sit on zero. */
export function Waterfall({ steps, format }: { steps: WaterfallStep[]; format: (v: number) => string }) {
  const bars = steps.map((s, i) => {
    if (s.kind === "total") return { ...s, from: Math.min(0, s.value), to: Math.max(0, s.value) };
    const start = steps.slice(0, i).reduce((sum, prev) => (prev.kind === "total" ? sum : sum + prev.value), 0);
    const end = start + s.value;
    return { ...s, from: Math.min(start, end), to: Math.max(start, end) };
  });
  const lo = Math.min(0, ...bars.map((b) => b.from));
  const hi = Math.max(0, ...bars.map((b) => b.to));
  const span = hi - lo || 1;
  const pct = (v: number) => ((v - lo) / span) * 100;
  return (
    <ul className="space-y-1.5">
      {bars.map((b) => {
        const color = b.kind === "total" ? (b.value >= 0 ? "#14241a" : "#b54a3a") : b.value >= 0 ? "#3d7a55" : "#c7a14a";
        return (
          <li key={b.label} className="grid grid-cols-[minmax(96px,34%)_1fr_auto] items-center gap-3 text-[12.5px]">
            <span className={cn("truncate", b.kind === "total" ? "font-semibold text-navy" : "text-navy")}>{b.label}</span>
            <span className="relative h-5 rounded bg-mist/60">
              <span className="absolute inset-y-0 w-px bg-line" style={{ left: `${pct(0)}%` }} />
              <span
                className="absolute inset-y-0.5 rounded-sm"
                style={{ left: `${pct(b.from)}%`, width: `${Math.max(0.6, pct(b.to) - pct(b.from))}%`, background: color }}
              />
            </span>
            <span className={cn("whitespace-nowrap text-right tabular", b.kind === "total" ? "font-semibold text-navy" : "text-navy")}>
              {b.value < 0 ? "− " : b.kind === "total" ? "" : "+ "}
              {format(Math.abs(b.value))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Cumulative cash from year 0 (−capex) with a straight annual surplus. */
export function PaybackChart({
  capex,
  annual,
  years = 10,
  format,
}: {
  capex: number;
  annual: number;
  years?: number;
  format: (v: number) => string;
}) {
  const W = 560;
  const H = 200;
  const pad = { l: 56, r: 12, t: 12, b: 26 };
  const pts = Array.from({ length: years + 1 }, (_, y) => ({ y, v: -capex + annual * y }));
  const lo = Math.min(...pts.map((p) => p.v), 0);
  const hi = Math.max(...pts.map((p) => p.v), 0);
  const span = hi - lo || 1;
  const x = (y: number) => pad.l + (y / years) * (W - pad.l - pad.r);
  const yPx = (v: number) => pad.t + ((hi - v) / span) * (H - pad.t - pad.b);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p.y).toFixed(1)},${yPx(p.v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(years).toFixed(1)},${yPx(0).toFixed(1)} L${x(0).toFixed(1)},${yPx(0).toFixed(1)} Z`;
  const payback = annual > 0 ? capex / annual : null;
  const ticks = [lo, 0, hi].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={payback ? `Payback in ${fmt(payback, 1)} years` : "No payback"}>
      <defs>
        <linearGradient id="cash-up" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#3d7a55" stopOpacity="0.28" />
          <stop offset="1" stopColor="#3d7a55" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={yPx(v)} y2={yPx(v)} stroke={v === 0 ? "#9aa8a0" : "#e1e7e3"} strokeDasharray={v === 0 ? undefined : "3 3"} />
          <text x={pad.l - 6} y={yPx(v) + 3.5} textAnchor="end" fontSize={10} fill="#5f6f66">
            {v === 0 ? "0" : `${v < 0 ? "−" : ""}${format(Math.abs(v))}`}
          </text>
        </g>
      ))}
      <path d={area} fill="url(#cash-up)" />
      <path d={line} fill="none" stroke="#2f5d42" strokeWidth={2} />
      {pts.map((p) => (
        <text key={p.y} x={x(p.y)} y={H - 8} textAnchor="middle" fontSize={10} fill="#5f6f66">
          {p.y === 0 ? "Y0" : p.y}
        </text>
      ))}
      {payback != null && payback <= years ? (
        <g>
          <line x1={x(payback)} x2={x(payback)} y1={pad.t} y2={H - pad.b} stroke="#14241a" strokeDasharray="4 3" />
          <circle cx={x(payback)} cy={yPx(0)} r={4.5} fill="#14241a" stroke="#fff" strokeWidth={2} />
          <text
            x={Math.min(x(payback) + 6, W - pad.r - 4)}
            y={pad.t + 12}
            fontSize={11}
            fontWeight={600}
            fill="#14241a"
            textAnchor={x(payback) > W - 140 ? "end" : "start"}
          >
            Payback {fmt(payback, 1)} years
          </text>
        </g>
      ) : null}
    </svg>
  );
}

export type Segment = { label: string; value: number; color: string };

/** One stacked bar per row on a shared scale, with a legend under it. */
export function StackedBars({
  rows,
  format,
}: {
  rows: { label: string; total: number; segments: Segment[] }[];
  format: (v: number) => string;
}) {
  const max = Math.max(...rows.map((r) => r.total), 1);
  const legend = new Map<string, string>();
  rows.forEach((r) => r.segments.forEach((s) => s.value > 0 && legend.set(s.label, s.color)));
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex items-baseline justify-between text-[12.5px]">
            <span className="font-semibold text-navy">{r.label}</span>
            <span className="tabular text-navy">{format(r.total)}</span>
          </div>
          <div className="flex h-6 overflow-hidden rounded-md bg-mist/60" style={{ width: `${(r.total / max) * 100}%`, minWidth: 6 }}>
            {r.segments
              .filter((s) => s.value > 0)
              .map((s) => (
                <span
                  key={s.label}
                  title={`${s.label}: ${format(s.value)}`}
                  style={{ width: `${(s.value / r.total) * 100}%`, background: s.color }}
                  className="h-full border-r border-white/70 last:border-r-0"
                />
              ))}
          </div>
        </div>
      ))}
      <ul className="flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11px] text-muted">
        {[...legend].map(([label, color]) => (
          <li key={label} className="inline-flex items-center gap-1.5">
            <i className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Switch({
  label,
  detail,
  on,
  onChange,
}: {
  label: string;
  detail?: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn(
        "flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition",
        on ? "border-invest/40 bg-invest-bg/60" : "border-line/80 bg-white/60 hover:border-leaf/40"
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-navy">{label}</span>
        {detail ? <span className="block text-xs text-muted">{detail}</span> : null}
      </span>
      <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition", on ? "bg-invest" : "bg-line")} aria-hidden>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left]", on ? "left-[22px]" : "left-0.5")} />
      </span>
    </button>
  );
}

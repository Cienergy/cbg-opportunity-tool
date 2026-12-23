import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "../lib/utils";

export function Fold({
  title,
  children,
  defaultOpen = false,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details className="rounded-2xl border border-line/70 bg-card/90" open={defaultOpen || undefined}>
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-navy">{title}</summary>
      <div className="space-y-4 px-4 pb-4">{children}</div>
    </details>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-line/80 bg-card/90 shadow-[0_1px_0_rgba(20,36,26,0.04)] backdrop-blur-sm",
        className
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-line/70 px-4 py-3.5">
      <div>
        <div className="text-sm font-semibold tracking-tight text-navy">{title}</div>
        {subtitle ? <div className="mt-0.5 text-xs text-muted">{subtitle}</div> : null}
      </div>
      {action}
    </div>
  );
}

export function CardBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn("p-4", className)}>{children}</div>;
}

export function Button({
  className,
  variant = "secondary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition duration-200",
        variant === "primary" &&
          "bg-leaf text-white hover:bg-navy-2 active:translate-y-px",
        variant === "secondary" &&
          "border border-line bg-card/90 text-navy hover:border-leaf/40 hover:bg-mist/60",
        variant === "ghost" && "text-muted hover:bg-mist/70 hover:text-navy",
        variant === "danger" && "bg-pass text-white hover:opacity-90",
        className
      )}
      {...props}
    />
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "w-full rounded-xl border border-line bg-white/80 px-3 py-2 text-sm outline-none transition focus:border-leaf/50 focus:ring-2 focus:ring-leaf/20",
        props.className
      )}
    />
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "w-full rounded-xl border border-line bg-white/80 px-3 py-2 text-sm outline-none transition focus:border-leaf/50 focus:ring-2 focus:ring-leaf/20",
        props.className
      )}
    />
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">{children}</label>;
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

export function CapsBadge({
  band,
  score,
}: {
  band: "high" | "med" | "low";
  score?: number;
}) {
  const label = band === "high" ? "High" : band === "med" ? "Med" : "Low";
  const styles =
    band === "high"
      ? "bg-invest-bg text-invest"
      : band === "med"
        ? "bg-watch-bg text-watch"
        : "bg-pass-bg text-pass";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold tracking-wide",
        styles
      )}
    >
      {label}
      {score != null ? <span className="tabular opacity-80">{score}</span> : null}
    </span>
  );
}

/** @deprecated use CapsBadge */
export function VerdictBadge({
  band,
  verdict,
  score,
}: {
  band?: "high" | "med" | "low";
  verdict?: "high" | "med" | "low" | string;
  score?: number;
}) {
  const b = (band || verdict || "med") as "high" | "med" | "low";
  const normalized = b === "high" || b === "med" || b === "low" ? b : "med";
  return <CapsBadge band={normalized} score={score} />;
}

export function LevelPill({ level }: { level: string }) {
  const normalized =
    level === "strong" || level === "high"
      ? "high"
      : level === "ok" || level === "med"
        ? "med"
        : "low";
  const styles =
    normalized === "high"
      ? "bg-invest-bg text-invest"
      : normalized === "med"
        ? "bg-watch-bg text-watch"
        : "bg-pass-bg text-pass";
  return (
    <span
      className={cn(
        "rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]",
        styles
      )}
    >
      {normalized}
    </span>
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-line/70 bg-white/55 px-3 py-2.5 backdrop-blur-sm">
      <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-muted">{label}</div>
      <div className="mt-1 tabular text-lg font-semibold tracking-tight text-navy">{value}</div>
      {hint ? <div className="mt-0.5 text-[10px] text-muted">{hint}</div> : null}
    </div>
  );
}

export function FreshnessBadge({ generatedAt }: { generatedAt?: string }) {
  if (!generatedAt) return null;
  const d = new Date(generatedAt);
  return (
    <span className="rounded-lg border border-line/80 bg-white/60 px-2.5 py-1 text-[11px] text-muted backdrop-blur-sm">
      {d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
    </span>
  );
}

export function PageIntro({
  eyebrow,
  title,
  body,
  action,
}: {
  eyebrow?: string;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="animate-rise mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {eyebrow ? (
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-leaf">
            {eyebrow}
          </div>
        ) : null}
        <h1 className="font-display text-3xl font-semibold tracking-tight text-navy md:text-[2.15rem]">
          {title}
        </h1>
        {body ? <p className="mt-2 text-sm leading-relaxed text-muted md:text-[15px]">{body}</p> : null}
      </div>
      {action}
    </div>
  );
}

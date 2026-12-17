import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "../lib/utils";

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl border border-line bg-card", className)}>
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
    <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
      <div>
        <div className="text-sm font-semibold text-navy">{title}</div>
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
        "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition",
        variant === "primary" && "bg-navy text-white hover:bg-navy-2",
        variant === "secondary" && "border border-line bg-white text-navy hover:bg-canvas",
        variant === "ghost" && "text-muted hover:bg-canvas hover:text-navy",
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
        "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none ring-navy-2 focus:ring-2",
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
        "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none ring-navy-2 focus:ring-2",
        props.className
      )}
    />
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <label className="mb-1 block text-xs font-medium text-muted">{children}</label>;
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
    <span className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold", styles)}>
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
    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide", styles)}>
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
    <div className="rounded-xl border border-line bg-card p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 tabular text-xl font-semibold text-navy">{value}</div>
      {hint ? <div className="mt-1 text-[11px] text-muted">{hint}</div> : null}
    </div>
  );
}

export function FreshnessBadge({ generatedAt }: { generatedAt?: string }) {
  if (!generatedAt) return null;
  const d = new Date(generatedAt);
  return (
    <span className="rounded-full border border-line bg-white px-2.5 py-1 text-[11px] text-muted">
      Data · {d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
    </span>
  );
}

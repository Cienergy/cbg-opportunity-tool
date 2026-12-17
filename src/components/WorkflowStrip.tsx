import { NavLink, useLocation } from "react-router-dom";
import { cn } from "../lib/utils";

const steps = [
  { to: "/scan", label: "Find" },
  { to: "/catchment", label: "Catchment" },
  { to: "/compare", label: "Compare" },
] as const;

/** Quiet path cue on tool pages — not shown on Home. */
export function WorkflowStrip() {
  const { pathname } = useLocation();
  if (pathname === "/" || pathname === "") return null;

  const activeIdx = steps.findIndex((s) => pathname.startsWith(s.to));
  if (activeIdx < 0) return null;

  return (
    <nav
      aria-label="Site selection path"
      className="no-print mb-5 flex flex-wrap items-center gap-1.5 text-xs text-muted"
    >
      {steps.map((s, i) => {
        const done = i < activeIdx;
        return (
          <span key={s.to} className="inline-flex items-center gap-1.5">
            {i > 0 ? <span className="text-line">→</span> : null}
            <NavLink
              to={s.to}
              className={({ isActive }) =>
                cn(
                  "rounded-lg px-2 py-1 font-semibold transition",
                  isActive && "bg-mist text-navy",
                  done && !isActive && "text-leaf",
                  !isActive && !done && "hover:text-navy"
                )
              }
            >
              {s.label}
            </NavLink>
          </span>
        );
      })}
    </nav>
  );
}

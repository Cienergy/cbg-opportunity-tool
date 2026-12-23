import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { PLATFORM_MODULES } from "../lib/modules";
import { useData } from "../lib/DataContext";

export function HomePage() {
  const { meta, ensureDataset } = useData();

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-leaf">
            Cienergy
          </div>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-navy md:text-4xl">
            Bioenergy Intelligence Platform
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Choose a module, then open its sections. Technology, finance, and earthworks follow the selected location.
          </p>
        </div>
        <span className="text-xs text-muted">
          {meta ? `${meta.districtCount} districts · ${meta.talukaCount ?? 0} talukas` : "Loading coverage…"}
        </span>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {PLATFORM_MODULES.map((mod, index) => (
          <article
            key={mod.id}
            className="flex min-h-[13.5rem] flex-col rounded-2xl border border-line/70 bg-card/90 p-5"
          >
            <div className="text-[11px] font-semibold tracking-[0.14em] text-muted">
              {String(index + 1).padStart(2, "0")}
              {mod.pending ? " · pending" : ""}
            </div>
            <h2 className="mt-2 font-display text-xl font-semibold text-navy">{mod.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{mod.body}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {mod.sections.map((section) => (
                <Link
                  key={section.to}
                  to={section.to}
                  onMouseEnter={() => ensureDataset()}
                  onFocus={() => ensureDataset()}
                  className="rounded-lg border border-line/80 bg-white/70 px-2.5 py-1 text-xs font-semibold text-navy hover:border-leaf/40"
                >
                  {section.label}
                </Link>
              ))}
            </div>
            <Link
              to={mod.to}
              onMouseEnter={() => ensureDataset()}
              className="mt-auto inline-flex items-center gap-1 pt-4 text-xs font-semibold text-leaf"
            >
              Open module
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}

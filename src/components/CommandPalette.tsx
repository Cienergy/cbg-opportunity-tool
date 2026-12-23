import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { useData } from "../lib/DataContext";
import { matchesState } from "../lib/types";

const shortcuts = [
  { type: "go" as const, label: "Home", to: "/" },
  { type: "go" as const, label: "Location Suitability", to: "/suitability/feedstock" },
  { type: "go" as const, label: "Demand", to: "/suitability/demand" },
  { type: "go" as const, label: "Competition", to: "/suitability/competition" },
  { type: "go" as const, label: "Cultivation", to: "/suitability/cultivation" },
  { type: "go" as const, label: "Site Selection Optimizer", to: "/scan" },
  { type: "go" as const, label: "Compare pinned locations", to: "/compare" },
  { type: "go" as const, label: "Plant Technology Selection", to: "/technology" },
  { type: "go" as const, label: "Financial Modelling", to: "/finance" },
  { type: "go" as const, label: "Inventory & Setting", to: "/inventory" },
  { type: "go" as const, label: "Earthworks Estimation", to: "/earthworks" },
  { type: "go" as const, label: "Carbon Tracing & Accounting", to: "/carbon" },
];

export function CommandPalette() {
  const { data } = useData();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hits = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return shortcuts;

    const navHits = shortcuts.filter((s) => s.label.toLowerCase().includes(query));
    if (!data) return navHits;

    const districts = data.districts
      .filter(
        (d) =>
          d.district?.toLowerCase().includes(query) ||
          d.state?.toLowerCase().includes(query)
      )
      .slice(0, 8)
      .map((d) => ({
        type: "district" as const,
        label: `${d.district}, ${d.state}`,
        to: `/suitability/feedstock?state=${encodeURIComponent(d.state || "")}&district=${encodeURIComponent(d.district || "")}`,
      }));
    const gas = data.gas
      .filter(
        (g) =>
          g.area?.toLowerCase().includes(query) ||
          g.gaId?.toLowerCase().includes(query) ||
          g.entity?.toLowerCase().includes(query)
      )
      .slice(0, 6)
      .map((g) => ({
        type: "ga" as const,
        label: `${g.area} (${g.gaId})`,
        to: `/ga?ga=${encodeURIComponent(String(g.gaId || ""))}`,
      }));
    const talukas = (data.talukas || [])
      .filter(
        (t) =>
          t.taluka?.toLowerCase().includes(query) ||
          t.district?.toLowerCase().includes(query)
      )
      .slice(0, 6)
      .map((t) => ({
        type: "taluka" as const,
        label: `${t.taluka}, ${t.district}`,
        to: `/suitability/feedstock?state=${encodeURIComponent(t.state || "")}&district=${encodeURIComponent(t.district || "")}&taluka=${encodeURIComponent(t.taluka || "")}${t.lat != null && t.lon != null ? `&lat=${t.lat}&lon=${t.lon}` : ""}`,
      }));
    return [...navHits, ...districts, ...gas, ...talukas];
  }, [data, q]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-navy/40 p-4 pt-[12vh] no-print"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line/80 bg-card/95 shadow-[0_12px_40px_rgba(20,36,26,0.18)] backdrop-blur"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line/70 px-3 py-3">
          <Search className="h-4 w-4 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Go to a tool, or search district / GA / taluka…"
            className="w-full bg-transparent text-sm outline-none"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">esc</kbd>
        </div>
        <div className="max-h-80 overflow-auto p-2">
          {hits.map((h) => (
            <button
              key={h.to + h.label}
              type="button"
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-mist/70"
              onClick={() => {
                navigate(h.to);
                setOpen(false);
                setQ("");
              }}
            >
              <span className="font-medium text-navy">{h.label}</span>
              <span className="text-[11px] uppercase tracking-wide text-muted">{h.type}</span>
            </button>
          ))}
        </div>
        {data && q.length >= 2 && (
          <div className="border-t border-line/70 px-3 py-2 text-[11px] text-muted">
            Tip: open Location Suitability for{" "}
            {data.districts.find(
              (d) => matchesState(d.state, q) || d.district?.toLowerCase().includes(q.toLowerCase())
            )?.district || "a district"}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { useData } from "../lib/DataContext";
import { matchesState } from "../lib/types";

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
    if (!data || q.trim().length < 1) return [];
    const query = q.trim().toLowerCase();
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
        to: `/district?state=${encodeURIComponent(d.state || "")}&district=${encodeURIComponent(d.district || "")}`,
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
        to: `/gas?ga=${encodeURIComponent(String(g.gaId || ""))}`,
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
        to: `/catchment?state=${encodeURIComponent(t.state || "")}&district=${encodeURIComponent(t.district || "")}&taluka=${encodeURIComponent(t.taluka || "")}`,
      }));
    return [...districts, ...gas, ...talukas];
  }, [data, q]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-navy/40 p-4 pt-[12vh] no-print" onClick={() => setOpen(false)}>
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-3 py-3">
          <Search className="h-4 w-4 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Jump to district, GA, taluka…"
            className="w-full bg-transparent text-sm outline-none"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">esc</kbd>
        </div>
        <div className="max-h-80 overflow-auto p-2">
          {hits.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-muted">Type to search · Cmd/Ctrl + K</div>
          ) : (
            hits.map((h) => (
              <button
                key={h.to + h.label}
                type="button"
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-canvas"
                onClick={() => {
                  navigate(h.to);
                  setOpen(false);
                  setQ("");
                }}
              >
                <span>{h.label}</span>
                <span className="text-[11px] uppercase tracking-wide text-muted">{h.type}</span>
              </button>
            ))
          )}
        </div>
        {data && q.length >= 2 && (
          <div className="border-t border-line px-3 py-2 text-[11px] text-muted">
            Tip: open catchment for{" "}
            {data.districts.find((d) => matchesState(d.state, q) || d.district?.toLowerCase().includes(q.toLowerCase()))?.district ||
              "a district"}{" "}
            via Catchment Explorer
          </div>
        )}
      </div>
    </div>
  );
}

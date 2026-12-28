import { useId, useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { District, Taluka } from "../lib/types";
import { cn } from "../lib/utils";

export type PlaceHit = { state: string; district: string; taluka?: string };

type Option = PlaceHit & { key: string; label: string; detail: string; haystack: string };

/** One box for every taluka and district in the dataset. */
export function PlaceSearch({
  talukas,
  districts,
  value,
  onSelect,
}: {
  talukas: Taluka[];
  districts: District[];
  value: string;
  onSelect: (hit: PlaceHit) => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const options = useMemo(() => {
    const rows: Option[] = [];
    for (const t of talukas) {
      if (!t.taluka || !t.district || !t.state) continue;
      rows.push({
        key: `t|${t.state}|${t.district}|${t.taluka}`,
        state: t.state,
        district: t.district,
        taluka: t.taluka,
        label: t.taluka,
        detail: `Taluka · ${t.district}, ${t.state}`,
        haystack: `${t.taluka} ${t.district} ${t.state}`.toLowerCase(),
      });
    }
    for (const d of districts) {
      if (!d.district || !d.state) continue;
      rows.push({
        key: `d|${d.state}|${d.district}`,
        state: d.state,
        district: d.district,
        label: d.district,
        detail: `District · ${d.state}`,
        haystack: `${d.district} ${d.state}`.toLowerCase(),
      });
    }
    return rows;
  }, [talukas, districts]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const starts: Option[] = [];
    const contains: Option[] = [];
    for (const o of options) {
      if (o.label.toLowerCase().startsWith(q)) starts.push(o);
      else if (o.haystack.includes(q)) contains.push(o);
      if (starts.length >= 8) break;
    }
    return [...starts, ...contains].slice(0, 8);
  }, [options, query]);

  const choose = (o: Option) => {
    onSelect({ state: o.state, district: o.district, taluka: o.taluka });
    setQuery("");
    setOpen(false);
  };

  const showList = open && matches.length > 0;

  return (
    <div className="relative">
      <label
        className={cn(
          "flex items-center gap-2 rounded-xl border bg-white px-3 py-2.5 text-sm transition",
          open ? "border-leaf ring-4 ring-leaf/15" : "border-line"
        )}
      >
        <Search className="h-4 w-4 shrink-0 text-muted" />
        <input
          role="combobox"
          aria-label="Search a taluka or district"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          value={open ? query : value}
          placeholder="Search a taluka or district"
          className="min-w-0 flex-1 bg-transparent font-medium text-navy outline-none placeholder:font-normal placeholder:text-muted"
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setActive(0);
          }}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(i + 1, matches.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter" && matches[active]) {
              e.preventDefault();
              choose(matches[active]);
              (e.target as HTMLInputElement).blur();
            } else if (e.key === "Escape") {
              setOpen(false);
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
      </label>
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-line bg-white p-1 shadow-[0_12px_30px_rgba(20,36,26,0.14)]"
        >
          {matches.map((o, i) => (
            <li
              key={o.key}
              role="option"
              aria-selected={i === active}
              className={cn(
                "cursor-pointer rounded-lg px-2.5 py-1.5",
                i === active ? "bg-mist" : "hover:bg-mist/60"
              )}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <div className="text-sm font-medium text-navy">{o.label}</div>
              <div className="text-[11px] text-muted">{o.detail}</div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

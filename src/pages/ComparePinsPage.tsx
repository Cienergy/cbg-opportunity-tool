import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { MapPinned, X } from "lucide-react";
import { Eyebrow, KpiStrip, MapStage, glass } from "../components/MapStage";
import { PointsMap, type MapPoint, type MapRing } from "../components/PointsMap";
import { Button } from "../components/ui";
import { useData } from "../lib/DataContext";
import { buildLocationCatchment, type LocationCatchment } from "../lib/locationCatchment";
import { catchmentBounds } from "../lib/mapCamera";
import { MAX_PINS, locationHref, siteId, useSite, type SelectedSite } from "../lib/SiteContext";
import { findDistrictInState } from "../lib/types";
import { DESKTOP_QUERY, useMediaQuery } from "../lib/useMediaQuery";
import { cn, fmt } from "../lib/utils";

const PIN_COLORS = ["#2f6b4f", "#b5722e", "#3b6ea5"];
const LETTERS = ["A", "B", "C"];

type Row = { pin: SelectedSite; catchment: LocationCatchment | null; id: string; color: string; letter: string };

type Metric = {
  label: string;
  hint?: string;
  value: (c: LocationCatchment) => number | null;
  show: (v: number, c: LocationCatchment) => ReactNode;
  better: "high" | "low" | null;
};

export function ComparePinsPage() {
  const { data, params, mode, loading, error } = useData();
  const { site, pins, activateSite, unpinSite } = useSite();
  const [hoverId, setHoverId] = useState<string | null>(null);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const isPellet = mode === "pellet";

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    return pins.map((pin, i) => {
      const district = findDistrictInState(data.districts, pin.state, pin.district);
      const catchment = district
        ? buildLocationCatchment({
            center: { lat: pin.lat, lon: pin.lon },
            radiusKm: pin.radiusKm,
            talukas: data.talukas || [],
            districts: data.districts,
            plants: data.plants,
            pellets: data.pelletUnits || [],
            closed: data.closedPlants || [],
            mills: data.sugarMills || [],
            sawmills: data.sawmills || [],
            host: district,
            params,
            mode,
          })
        : null;
      return { pin, catchment, id: siteId(pin), color: PIN_COLORS[i % 3], letter: LETTERS[i % 3] };
    });
  }, [data, pins, params, mode]);

  const metrics = useMemo<Metric[]>(
    () => [
      {
        label: "Surplus in radius",
        value: (c) => c.totalSurplusKtpa,
        show: (v) => `${fmt(v, 0)} KTPA`,
        better: "high",
      },
      {
        label: "Top crop",
        value: (c) => c.topCrop?.ktpa ?? null,
        show: (_v, c) => c.topCrop?.label || "—",
        better: null,
      },
      {
        label: "Crop production",
        value: (c) => c.cropProductionKtpa,
        show: (v) => `${fmt(v, 0)} KTPA`,
        better: "high",
      },
      isPellet
        ? {
            label: "Industrial biomass",
            value: (c) => c.industrialKtpa,
            show: (v) => `${fmt(v, 0)} KTPA`,
            better: "high",
          }
        : {
            label: "Gas demand",
            value: (c) => c.demandTpd,
            show: (v) => `${fmt(v, 1)} TPD`,
            better: "high",
          },
      {
        label: isPellet ? "Pellet competition" : "CBG competition",
        value: (c) => c.competitors,
        show: (v) => fmt(v, 0),
        better: "low",
      },
      ...(isPellet
        ? []
        : [
            {
              label: "Nearest pipeline",
              value: (c: LocationCatchment) => c.pipelineKm,
              show: (v: number) => `${fmt(v, 0)} km`,
              better: "low" as const,
            },
          ]),
      {
        label: "Talukas in radius",
        value: (c) => c.talukas.length,
        show: (v) => fmt(v, 0),
        better: null,
      },
      {
        label: "Checks passed",
        value: (c) => c.checks.filter((k) => k.pass).length,
        show: (v, c) => `${v} of ${c.checks.length}`,
        better: "high",
      },
    ],
    [isPellet]
  );

  const leaders = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const m of metrics) {
      if (!m.better || rows.length < 2) continue;
      const vals = rows.map((r) => (r.catchment ? m.value(r.catchment) : null));
      const nums = vals.filter((v): v is number => v != null && Number.isFinite(v));
      if (nums.length < 2) continue;
      const best = m.better === "high" ? Math.max(...nums) : Math.min(...nums);
      if (nums.every((v) => v === best)) continue;
      out.set(
        m.label,
        rows.filter((_, i) => vals[i] === best).map((r) => r.id)
      );
    }
    return out;
  }, [metrics, rows]);

  const wins = (id: string) => [...leaders.values()].filter((ids) => ids.includes(id)).length;

  if (loading) return <div className="py-16 text-center text-muted">Loading…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  const points: MapPoint[] = rows.map((r) => ({
    id: r.id,
    lat: r.pin.lat,
    lon: r.pin.lon,
    color: r.color,
    label: `${r.letter}: ${r.pin.label}`,
    badge: r.letter,
  }));
  const rings: MapRing[] = rows.map((r) => ({
    id: r.id,
    lat: r.pin.lat,
    lon: r.pin.lon,
    radiusKm: r.pin.radiusKm,
    color: r.color,
  }));
  const focus = rows.flatMap((r) => catchmentBounds(r.pin.lat, r.pin.lon, r.pin.radiusKm));
  const focusKey = rows.map((r) => `${r.id}:${r.pin.radiusKm}`).join("|");
  const boardWidth = rows.length >= 3 ? 600 : 500;
  const mapInset = isDesktop ? { top: 56, right: rows.length ? boardWidth + 12 : 0 } : { top: 56 };

  const leaderOf = (label: string) => {
    const ids = leaders.get(label);
    if (!ids) return null;
    return rows.filter((r) => ids.includes(r.id));
  };
  const kpis = [
    { label: "Pinned", value: `${rows.length} of ${MAX_PINS}` },
    ...(["Surplus in radius", isPellet ? "Industrial biomass" : "Gas demand", isPellet ? "Pellet competition" : "CBG competition"]
      .map((label) => {
        const lead = leaderOf(label);
        if (!lead?.length) return null;
        const title =
          label === "Surplus in radius" ? "Most surplus" : label.endsWith("competition") ? "Least competition" : `Most ${label.toLowerCase()}`;
        return { label: title, value: lead.map((r) => r.pin.label).join(", ") };
      })
      .filter(Boolean) as { label: string; value: string }[]),
  ];

  const board = rows.length ? (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl",
        glass,
        isDesktop && "absolute bottom-3 right-3 top-[68px] z-20"
      )}
      style={isDesktop ? { width: boardWidth } : undefined}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-line/70 px-4 py-3">
        <Eyebrow>Side by side</Eyebrow>
        <span className="text-[11px] text-muted">Each on its own saved radius</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full table-fixed border-collapse text-[12.5px]">
          <colgroup>
            <col className="w-[92px] sm:w-[132px]" />
            {rows.map((r) => (
              <col key={r.id} />
            ))}
          </colgroup>
          <thead className="sticky top-0 z-10 bg-card">
            <tr className="border-b border-line/70 align-top">
              <th scope="col" className="px-3 py-3 text-left">
                <span className="sr-only">Metric</span>
              </th>
              {rows.map((r) => (
                <th
                  key={r.id}
                  scope="col"
                  onMouseEnter={() => setHoverId(r.id)}
                  onMouseLeave={() => setHoverId(null)}
                  className={cn("px-3 py-3 text-left font-normal transition", hoverId === r.id && "bg-mist/70")}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span
                      className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
                      style={{ background: r.color }}
                      aria-hidden
                    >
                      {r.letter}
                    </span>
                    <button
                      type="button"
                      aria-label={`Unpin ${r.pin.label}`}
                      onClick={() => unpinSite(r.id)}
                      className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white hover:text-navy"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-1.5 truncate text-sm font-semibold text-navy">{r.pin.label}</div>
                  <div className="truncate text-[11px] text-muted">
                    {r.pin.district}, {r.pin.state} · {r.pin.radiusKm} km
                  </div>
                  {r.catchment && rows.length > 1 ? (
                    <div className="mt-1 text-[11px] font-semibold text-leaf">
                      Leads on {wins(r.id)} of {leaders.size}
                    </div>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map((m) => {
              const lead = leaders.get(m.label) || [];
              return (
                <tr key={m.label} className="border-b border-dashed border-line/70 last:border-b-0">
                  <th scope="row" className="py-2 pl-3 pr-1 text-left font-normal text-muted sm:px-3">
                    {m.label}
                    {m.better ? (
                      <span className="block text-[10px] text-muted/80">
                        {m.better === "high" ? "Higher is better" : "Lower is better"}
                      </span>
                    ) : null}
                  </th>
                  {rows.map((r) => {
                    const v = r.catchment ? m.value(r.catchment) : null;
                    const best = lead.includes(r.id);
                    return (
                      <td
                        key={r.id}
                        className={cn("px-2 py-2 tabular text-navy transition sm:px-3", hoverId === r.id && "bg-mist/70")}
                      >
                        <span
                          className={cn(
                            "inline-block rounded-md",
                            best && "-mx-1.5 bg-invest-bg px-1.5 font-semibold text-invest"
                          )}
                        >
                          {r.catchment && v != null && Number.isFinite(v) ? m.show(v, r.catchment) : "—"}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div
        className="grid shrink-0 gap-2 border-t border-line/70 px-3 py-3"
        style={{ gridTemplateColumns: `${isDesktop ? 120 : 80}px repeat(${rows.length}, 1fr)` }}
      >
        <span className="self-center text-[11px] text-muted">
          {pins.length < MAX_PINS ? (
            <Link to="/suitability/feedstock" className="font-semibold text-leaf hover:underline">
              Pin another
            </Link>
          ) : (
            "Three is the limit"
          )}
        </span>
        {rows.map((r) => {
          const active = site && siteId(site) === r.id;
          return (
            <div key={r.id} className="flex flex-col gap-1.5">
              <Button
                variant={active ? "secondary" : "primary"}
                className={cn("w-full rounded-full px-2 text-xs", !active && "bg-navy hover:bg-navy-2")}
                aria-pressed={Boolean(active)}
                onClick={() => activateSite(r.id)}
              >
                {active ? "In use" : "Use this"}
              </Button>
              <Link to={locationHref(r.pin)} className="text-center text-[11px] font-semibold text-leaf hover:underline">
                Open suitability
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-4">
      <MapStage>
        <div className="absolute inset-0">
          <PointsMap
            points={points}
            rings={rings}
            highlightId={hoverId}
            onHover={setHoverId}
            focus={focus.length ? focus : undefined}
            focusKey={focusKey}
            maxZoom={10}
            inset={mapInset}
          />
        </div>
        <KpiStrip items={kpis} />
        {isDesktop ? board : null}
        {!rows.length ? (
          <div className="absolute inset-0 z-20 grid place-items-center p-4">
            <div className={cn("max-w-sm rounded-2xl p-5 text-center", glass)}>
              <MapPinned className="mx-auto h-6 w-6 text-leaf" />
              <h1 className="mt-2 font-display text-xl font-semibold text-navy">Nothing pinned yet</h1>
              <p className="mt-1 text-sm text-muted">
                Pin up to three locations in Location Suitability or the Site Selection Optimizer to compare them here.
              </p>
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
          </div>
        ) : null}
      </MapStage>
      {!isDesktop ? board : null}
    </div>
  );
}

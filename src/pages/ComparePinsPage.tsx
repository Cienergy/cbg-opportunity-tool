import { Link } from "react-router-dom";
import { DprExportButton } from "../components/DprExportButton";
import { Button, Card, CardBody, CardHeader, PageIntro } from "../components/ui";
import { useData } from "../lib/DataContext";
import { buildLocationCatchment } from "../lib/locationCatchment";
import { locationHref, siteId, useSite } from "../lib/SiteContext";
import { findDistrictInState } from "../lib/types";
import { fmt } from "../lib/utils";

export function ComparePinsPage() {
  const { data, params, mode, loading, error } = useData();
  const { pins, activateSite } = useSite();

  if (loading) return <div className="py-16 text-center text-muted">Loading…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  const rows = pins.map((pin) => {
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
    return { pin, catchment };
  });

  return (
    <div className="space-y-4">
      <PageIntro
        eyebrow="Location Suitability"
        title="Compare pinned locations"
        body="Up to three pinned locations are compared on the radius saved with each one."
      />
      {!pins.length ? (
        <Card>
          <CardBody>
            <p className="text-sm text-muted">Pin a location in Location Suitability or Site Selection Optimizer first.</p>
            <Link to="/suitability/feedstock" className="mt-3 inline-block">
              <Button variant="primary">Open Location Suitability</Button>
            </Link>
          </CardBody>
        </Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-3">
          {rows.map(({ pin, catchment }) => (
            <Card key={siteId(pin)}>
              <CardHeader
                title={pin.label}
                subtitle={`${pin.district}, ${pin.state} · ${pin.radiusKm} km`}
                action={
                  <Button
                    variant="secondary"
                    onClick={() => activateSite(siteId(pin))}
                  >
                    Use this
                  </Button>
                }
              />
              <CardBody className="space-y-2 text-sm">
                <div>Surplus {catchment ? `${fmt(catchment.totalSurplusKtpa, 0)} KTPA` : "—"}</div>
                <div>Top crop {catchment?.topCrop?.label || "—"}</div>
                <div>
                  {mode === "pellet" ? "Industrial biomass" : "Gas demand"}{" "}
                  {catchment
                    ? mode === "pellet"
                      ? `${fmt(catchment.industrialKtpa, 0)} KTPA`
                      : `${fmt(catchment.demandTpd, 1)} TPD`
                    : "—"}
                </div>
                <div>Competitors {catchment ? catchment.competitors : "—"}</div>
                <div>Score {catchment ? `${catchment.score} · ${catchment.band}` : "—"}</div>
                <Link to={locationHref(pin)} className="inline-block font-semibold text-leaf">
                  Open suitability
                </Link>
                <DprExportButton compact forSite={pin} />
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

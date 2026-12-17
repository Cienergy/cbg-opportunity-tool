import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { GasCatchment } from "../lib/gasCatchment";
import { fmt } from "../lib/feasibility";
import type { BusinessMode, District, Plant } from "../lib/types";
import { Card, CardBody, CardHeader } from "./ui";

const COLORS = ["#16a34a", "#d97706", "#2563eb", "#dc2626", "#0ea5e9", "#1f4e78"];

type Props = {
  district: District;
  catchment: GasCatchment;
  plants: Plant[];
  mode?: BusinessMode;
};

export function DistrictCharts({ district, catchment, plants, mode = "cbg" }: Props) {
  const isPellet = mode === "pellet";
  const growthStack = [
    {
      period: "Today",
      "Home GA": Number(catchment.homeDemandNow.toFixed(2)) || Number(catchment.districtDemandNow.toFixed(2)),
      "Nearby GAs": Number(catchment.nearbyDemandNow.toFixed(2)),
    },
    {
      period: "Year 5",
      "Home GA": Number(catchment.homeDemand5y.toFixed(2)) || Number(catchment.districtDemand5y.toFixed(2)),
      "Nearby GAs": Number(catchment.nearbyDemand5y.toFixed(2)),
    },
  ];

  const trajectory = [0, 1, 2, 3, 4, 5].map((y) => {
    const t = y / 5;
    const lerp = (a: number, b: number) => a + (b - a) * t;
    return {
      year: `Y${y}`,
      district: Number(lerp(catchment.districtDemandNow, catchment.districtDemand5y).toFixed(2)),
      addressable: Number(lerp(catchment.addressableNow, catchment.addressable5y).toFixed(2)),
    };
  });

  const biomass = [
    { name: "Rice", value: district.riceSurplus || 0 },
    { name: "Wheat", value: district.wheatSurplus || 0 },
    { name: "Maize", value: district.maizeSurplus || 0 },
  ].filter((x) => x.value > 0);

  const otherBio = Math.max(
    0,
    (district.netSurplusKtpa || 0) - biomass.reduce((s, x) => s + x.value, 0)
  );
  if (otherBio > 0.5) biomass.push({ name: "Other / residual", value: otherBio });

  const statusMix = isPellet
    ? [
        { name: "Pellet / briquette units", value: district.pelletUnitCount || 0 },
        { name: "Closed units", value: district.closedPlantCount || 0 },
      ].filter((x) => x.value > 0)
    : ["Functional", "Completed", "Under Construction", "Yet to start construction"]
        .map((status) => ({
          name: status,
          value: plants.filter((p) => (p.status || "") === status).length,
        }))
        .filter((x) => x.value > 0);

  if (!isPellet && statusMix.length === 0 && district.plantCount > 0) {
    statusMix.push(
      { name: "Functional", value: district.functionalCompleted },
      { name: "Under construction", value: district.underConstruction },
      { name: "Yet to start", value: district.yetToStart }
    );
  }

  const gaBars = [...catchment.home, ...catchment.nearby]
    .map((l) => ({
      name: `${l.ga.gaId || ""} ${l.ga.area || ""}`.trim().slice(0, 28),
      now: Number((l.ga.currentDemandTpd || 0).toFixed(2)),
      y5: Number((l.ga.futureDemandTpd || 0).toFixed(2)),
    }))
    .sort((a, b) => b.y5 - a.y5)
    .slice(0, 10);

  const infraGrowth = [
    { metric: "CNG stations", Today: catchment.cngNow, "Year 5": catchment.cng5y },
    {
      metric: "PNG HH (k)",
      Today: Number((catchment.pngNow / 1000).toFixed(1)),
      "Year 5": Number((catchment.png5y / 1000).toFixed(1)),
    },
  ];

  const residueMix = [
    { name: "Agro surplus", value: district.agroSurplusKtpa || district.netSurplusKtpa || 0 },
    { name: "Sawdust", value: district.sawdustKtpa || 0 },
    { name: "Bagasse", value: district.bagasseKtpa || 0 },
  ].filter((x) => x.value > 0);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {!isPellet && (
        <>
          <Card>
            <CardHeader
              title="Addressable demand"
              subtitle={`${fmt(catchment.growthMultiple, 1)}× · ${fmt(catchment.cagrPct, 1)}% CAGR`}
            />
            <CardBody className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={growthStack}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                  <YAxis unit=" TPD" width={48} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Home GA" stackId="a" fill="#0ea5e9" />
                  <Bar dataKey="Nearby GAs" stackId="a" fill="#d97706" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Growth path" />
            <CardBody className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trajectory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="year" />
                  <YAxis width={48} />
                  <Tooltip />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="district"
                    name="District only"
                    stroke="#2563eb"
                    fill="#dbeafe"
                  />
                  <Area
                    type="monotone"
                    dataKey="addressable"
                    name="With nearby GAs"
                    stroke="#16a34a"
                    fill="#dcfce7"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Nearby GA offtake" />
            <CardBody className="h-72">
              {gaBars.length === 0 ? (
                <p className="text-sm text-muted">No GA matches found for this district / peers.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={gaBars} layout="vertical" margin={{ left: 24, right: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" />
                    <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="now" name="Today TPD" fill="#2563eb" />
                    <Bar dataKey="y5" name="5Y TPD" fill="#16a34a" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="CGD network growth" />
            <CardBody className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={infraGrowth}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="metric" />
                  <YAxis width={40} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Today" fill="#d97706" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="Year 5" fill="#16a34a" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>
        </>
      )}

      {isPellet && (
        <Card>
          <CardHeader title="Residue for pellets" subtitle="KTPA available in district" />
          <CardBody className="h-64">
            {residueMix.length === 0 ? (
              <p className="text-sm text-muted">No residue break-up for this district.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={residueMix}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {residueMix.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => `${fmt(Number(v), 1)} KTPA`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Biomass mix" subtitle="KTPA" />
        <CardBody className="h-64">
          {biomass.length === 0 ? (
            <p className="text-sm text-muted">No crop surplus break-up for this district.</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={biomass} dataKey="value" nameKey="name" innerRadius={48} outerRadius={88} paddingAngle={2}>
                  {biomass.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => `${fmt(Number(v), 1)} KTPA`} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={isPellet ? "Pellet competition" : "CBG plant status"}
          subtitle={isPellet ? "Units in this district" : "Registered CBG plants"}
        />
        <CardBody className="h-64">
          {statusMix.every((x) => !x.value) ? (
            <p className="text-sm text-muted">
              {isPellet ? "No pellet / briquette units — open district." : "No CBG plants — open district."}
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={statusMix.filter((x) => x.value > 0)} dataKey="value" nameKey="name" outerRadius={88}>
                  {statusMix.map((_, i) => (
                    <Cell key={i} fill={COLORS[(i + 2) % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

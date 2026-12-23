export type PlatformModule = {
  id: string;
  title: string;
  navLabel: string;
  body: string;
  outcome: string;
  to: string;
  pending?: boolean;
  sections: { to: string; label: string }[];
};

/** Homepage modules follow the platform slide. Carbon tracing stays listed until that module is built. */
export const PLATFORM_MODULES: PlatformModule[] = [
  {
    id: "feedstock",
    title: "Feedstock & Location Intelligence",
    navLabel: "Feedstock & Location",
    body: "Taluka biomass, competition, cultivation fit, and district feedstock.",
    outcome: "See which crops and residues are in surplus, and how that district compares.",
    to: "/district",
    sections: [
      { to: "/district", label: "District feedstock" },
      { to: "/compare", label: "Compare districts" },
    ],
  },
  {
    id: "site",
    title: "Site Selection Optimizer",
    navLabel: "Site Selection",
    body: "Scan talukas, then analyse one PIN for feedstock, gas demand, and pipeline reach.",
    outcome: "Rank talukas, then read one PIN for feedstock, competitors, gas demand, and pipeline reach.",
    to: "/location",
    sections: [
      { to: "/scan", label: "Scan" },
      { to: "/location", label: "Location" },
      { to: "/ga", label: "GA and pipeline" },
    ],
  },
  {
    id: "technology",
    title: "Plant Technology Selection",
    navLabel: "Plant Technology",
    body: "Match the feed mix to pretreatment, digestion, output, and utilities.",
    outcome: "Set the feed mix and see digesters, machines, land, and utilities for that location.",
    to: "/technology",
    sections: [
      { to: "/technology", label: "Technology" },
      { to: "/inventory", label: "Inventory & Setting" },
    ],
  },
  {
    id: "finance",
    title: "Financial Modelling",
    navLabel: "Financial Modelling",
    body: "Capex, returns, and central and state subsidy for the selected plant.",
    outcome: "Read capex, EBITDA, and payback, with central and state subsidy switched on or off.",
    to: "/finance",
    sections: [{ to: "/finance", label: "Finance" }],
  },
  {
    id: "earthworks",
    title: "Earthworks Estimation",
    navLabel: "Earthworks",
    body: "Clearing, levelling, tank excavation, road formation, and surplus soil for the sized plot.",
    outcome: "Estimate clearing, levelling, excavation, roads, and surplus soil for the sized plot.",
    to: "/earthworks",
    sections: [{ to: "/earthworks", label: "Earthworks" }],
  },
  {
    id: "carbon",
    title: "Carbon Tracing & Accounting",
    navLabel: "Carbon",
    body: "Carbon tracing is listed on the platform and is not in this desk yet.",
    outcome: "Carbon tracing will use the same selected location when this module is added.",
    to: "/carbon",
    pending: true,
    sections: [{ to: "/carbon", label: "Carbon" }],
  },
];

export function moduleForPath(pathname: string) {
  return PLATFORM_MODULES.find((mod) => mod.sections.some((section) => pathname === section.to || pathname.startsWith(`${section.to}/`)));
}

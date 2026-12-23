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

export const PLATFORM_MODULES: PlatformModule[] = [
  {
    id: "feedstock",
    title: "Location Suitability",
    navLabel: "Location Suitability",
    body: "Read feedstock, demand, competition, and cultivation for one location.",
    outcome: "See whether a chosen point can support the plant.",
    to: "/suitability/feedstock",
    sections: [
      { to: "/suitability/feedstock", label: "Feedstock" },
      { to: "/suitability/demand", label: "Demand" },
      { to: "/suitability/competition", label: "Competition" },
      { to: "/suitability/cultivation", label: "Cultivation" },
      { to: "/compare", label: "Compare" },
    ],
  },
  {
    id: "site",
    title: "Site Selection Optimizer",
    navLabel: "Site Selection Optimizer",
    body: "Choose a state and district, then rank talukas for the plant.",
    outcome: "Find talukas that match the feedstock, demand, and competition need.",
    to: "/scan",
    sections: [
      { to: "/scan", label: "Scan" },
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
    outcome: "Earthworks will use the pinned location when this module is added.",
    to: "/earthworks",
    pending: true,
    sections: [{ to: "/earthworks", label: "Earthworks" }],
  },
  {
    id: "carbon",
    title: "Carbon Tracing & Accounting",
    navLabel: "Carbon",
    body: "Carbon tracing is listed on the platform and is not in this desk yet.",
    outcome: "Carbon tracing will use the same pinned location when this module is added.",
    to: "/carbon",
    pending: true,
    sections: [{ to: "/carbon", label: "Carbon" }],
  },
];

export function moduleForPath(pathname: string) {
  return PLATFORM_MODULES.find((mod) =>
    mod.sections.some((section) => pathname === section.to || pathname.startsWith(`${section.to}/`))
  );
}

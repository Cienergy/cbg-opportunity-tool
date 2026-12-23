export type PlatformModule = {
  id: string;
  title: string;
  body: string;
  to: string;
  pending?: boolean;
  sections: { to: string; label: string }[];
};

/** Homepage modules follow the platform slide. Carbon tracing stays listed until that module is built. */
export const PLATFORM_MODULES: PlatformModule[] = [
  {
    id: "feedstock",
    title: "Feedstock & Location Intelligence",
    body: "Taluka biomass, competition, cultivation fit, and district feedstock.",
    to: "/district",
    sections: [
      { to: "/district", label: "District feedstock" },
      { to: "/compare", label: "Compare districts" },
    ],
  },
  {
    id: "site",
    title: "Site Selection Optimizer",
    body: "Scan talukas, then analyse one PIN for feedstock, gas demand, and pipeline reach.",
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
    body: "Match the feed mix to pretreatment, digestion, output, and utilities.",
    to: "/technology",
    sections: [
      { to: "/technology", label: "Technology" },
      { to: "/inventory", label: "Inventory & Setting" },
    ],
  },
  {
    id: "finance",
    title: "Financial Modelling",
    body: "Capex, returns, and central and state subsidy for the selected plant.",
    to: "/finance",
    sections: [{ to: "/finance", label: "Finance" }],
  },
  {
    id: "earthworks",
    title: "Earthworks Estimation",
    body: "Clearing, levelling, tank excavation, road formation, and surplus soil for the sized plot.",
    to: "/earthworks",
    sections: [{ to: "/earthworks", label: "Earthworks" }],
  },
  {
    id: "carbon",
    title: "Carbon Tracing & Accounting",
    body: "Carbon tracing is listed on the platform and is not in this desk yet.",
    to: "/carbon",
    pending: true,
    sections: [{ to: "/carbon", label: "Carbon" }],
  },
];

export function moduleForPath(pathname: string) {
  return PLATFORM_MODULES.find((mod) => mod.sections.some((section) => pathname === section.to || pathname.startsWith(`${section.to}/`)));
}

import type { Dataset, District } from "./types";
import { matchesState } from "./types";
import { FEED_BY_ID, type FeedId } from "./feedCatalog";
import type { InventoryConfig } from "./plantInventory";
import type { LocationCatchment } from "./locationCatchment";

export type FeedStock = {
  id: FeedId;
  label: string;
  availableKtpa: number;
  source: string;
};

function kt(t: number) {
  return t / 1000;
}

/** District feedstock pool used by Plant and Finance. */
export function districtFeedPool(
  data: Dataset,
  district: District,
  inv: InventoryConfig
): FeedStock[] {
  const talukas = (data.talukas ?? []).filter(
    (t) => matchesState(t.state, district.state) && (t.district || "").toLowerCase() === (district.district || "").toLowerCase()
  );
  const sum = (pick: (t: (typeof talukas)[number]) => number) => talukas.reduce((s, t) => s + pick(t), 0);

  const mills = (data.sugarMills ?? []).filter(
    (m) => m.include && matchesState(m.state, district.state) && (m.district || "").toLowerCase() === (district.district || "").toLowerCase()
  );
  const pressMudT = mills.reduce((s, m) => s + (m.pressMudT || 0), 0);
  const caneTrashT = mills.reduce((s, m) => s + (m.caneTrashSurplusT || 0), 0);
  const bagasseT = mills.reduce((s, m) => s + (m.bagasseSurplusT || 0), 0);

  const mswKtpa = talukas.length ? kt(sum((t) => t.mswT || 0)) : district.mswKtpa || 0;
  const ofmsw = mswKtpa * inv.organicFraction * inv.mswCollection;

  const rows: FeedStock[] = [
    { id: "paddy", label: FEED_BY_ID.paddy.label, availableKtpa: district.riceSurplus || kt(sum((t) => t.riceT || 0)), source: "District paddy surplus" },
    { id: "wheat", label: FEED_BY_ID.wheat.label, availableKtpa: district.wheatSurplus || kt(sum((t) => t.wheatT || 0)), source: "District wheat surplus" },
    { id: "maize", label: FEED_BY_ID.maize.label, availableKtpa: district.maizeSurplus || kt(sum((t) => t.maizeT || 0)), source: "District maize surplus" },
    { id: "cotton", label: FEED_BY_ID.cotton.label, availableKtpa: kt(sum((t) => t.cottonT || 0)), source: "Taluka cotton stalk" },
    { id: "soybean", label: FEED_BY_ID.soybean.label, availableKtpa: kt(sum((t) => t.soybeanT || 0)), source: "Taluka soybean residue" },
    {
      id: "cane",
      label: FEED_BY_ID.cane.label,
      availableKtpa: caneTrashT > 0 ? kt(caneTrashT) : kt(sum((t) => t.sugarcaneT || 0)),
      source: caneTrashT > 0 ? "Sugar-mill cane trash" : "Taluka cane trash",
    },
    { id: "pressmud", label: FEED_BY_ID.pressmud.label, availableKtpa: kt(pressMudT), source: "Sugar-mill press mud" },
    { id: "ofmsw", label: FEED_BY_ID.ofmsw.label, availableKtpa: ofmsw, source: "MSW × organic fraction × collection" },
    { id: "napier", label: FEED_BY_ID.napier.label, availableKtpa: kt(sum((t) => t.napierT || 0)), source: "Taluka Napier" },
    { id: "sawdust", label: FEED_BY_ID.sawdust.label, availableKtpa: district.sawdustKtpa || kt(sum((t) => t.sawdustT || 0)), source: "Sawmill sawdust" },
    { id: "bagasse", label: FEED_BY_ID.bagasse.label, availableKtpa: district.bagasseKtpa || kt(bagasseT), source: "Sugar-mill bagasse" },
  ];

  return rows.map((r) => ({ ...r, availableKtpa: Math.max(0, r.availableKtpa) }));
}

function cropKtpa(catchment: LocationCatchment, id: string) {
  return catchment.crops.find((c) => c.id === id)?.ktpa ?? 0;
}

/** Feed pool for the selected Location catchment: PIN or district centre plus radius. */
export function catchmentFeedPool(catchment: LocationCatchment, inv: InventoryConfig): FeedStock[] {
  const pressMudT = catchment.mills.reduce((s, m) => s + (m.pressMudT || 0), 0);
  const caneTrashT = catchment.mills.reduce((s, m) => s + (m.caneTrashSurplusT || 0), 0);
  const rows: FeedStock[] = [
    { id: "paddy", label: FEED_BY_ID.paddy.label, availableKtpa: cropKtpa(catchment, "rice"), source: "Catchment paddy straw" },
    { id: "wheat", label: FEED_BY_ID.wheat.label, availableKtpa: cropKtpa(catchment, "wheat"), source: "Catchment wheat straw" },
    { id: "maize", label: FEED_BY_ID.maize.label, availableKtpa: cropKtpa(catchment, "maize"), source: "Catchment maize stover" },
    { id: "cotton", label: FEED_BY_ID.cotton.label, availableKtpa: cropKtpa(catchment, "cotton"), source: "Catchment cotton stalk" },
    { id: "soybean", label: FEED_BY_ID.soybean.label, availableKtpa: catchment.soybeanKtpa || cropKtpa(catchment, "soybean"), source: "Catchment soybean residue" },
    {
      id: "cane",
      label: FEED_BY_ID.cane.label,
      availableKtpa: caneTrashT > 0 ? caneTrashT / 1000 : catchment.caneKtpa,
      source: caneTrashT > 0 ? "Sugar mills in radius" : "Catchment cane trash",
    },
    { id: "pressmud", label: FEED_BY_ID.pressmud.label, availableKtpa: pressMudT / 1000, source: "Sugar mills in radius" },
    {
      id: "ofmsw",
      label: FEED_BY_ID.ofmsw.label,
      availableKtpa: catchment.mswKtpa * inv.organicFraction * inv.mswCollection,
      source: "Catchment MSW × organic fraction × collection",
    },
    { id: "napier", label: FEED_BY_ID.napier.label, availableKtpa: catchment.napierKtpa, source: "Catchment Napier" },
    { id: "sawdust", label: FEED_BY_ID.sawdust.label, availableKtpa: catchment.sawdustKtpa, source: "Catchment sawdust" },
    { id: "bagasse", label: FEED_BY_ID.bagasse.label, availableKtpa: catchment.bagasseKtpa, source: "Catchment bagasse" },
  ];
  return rows.map((r) => ({ ...r, availableKtpa: Math.max(0, r.availableKtpa) }));
}

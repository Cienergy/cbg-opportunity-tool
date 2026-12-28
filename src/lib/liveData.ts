export type AgroBundle = {
  ok: boolean;
  sample?: boolean;
  message?: string;
  fetchedAt?: string;
  polyid?: string | null;
  weather: {
    tempC: number | null;
    humidity: number | null;
    windMs: number | null;
    description: string | null;
  } | null;
  soil: { moisture: number | null; t0C: number | null; t10C: number | null } | null;
  ndvi: { dt: string; mean: number; source?: string }[];
};

export type BhuvanCatalog = {
  ok: boolean;
  wms: string;
  layers: { id: string; label: string; group: string }[];
  note?: string;
};

export async function fetchAgroBundle(lat: number, lon: number): Promise<AgroBundle> {
  const res = await fetch(`/api/agro?action=bundle&lat=${lat}&lon=${lon}`);
  if (!res.ok) throw new Error(`Agromonitoring proxy ${res.status}`);
  return (await res.json()) as AgroBundle;
}

export async function fetchBhuvanCatalog(): Promise<BhuvanCatalog> {
  const res = await fetch(`/api/bhuvan?action=catalog`);
  if (!res.ok) throw new Error(`Bhuvan proxy ${res.status}`);
  return (await res.json()) as BhuvanCatalog;
}

/** Latest NDVI mean from series */
export function latestNdvi(bundle: AgroBundle | null | undefined): number | null {
  if (!bundle?.ndvi?.length) return null;
  return bundle.ndvi[bundle.ndvi.length - 1]?.mean ?? null;
}

/**
 * Agromonitoring proxy — keeps AGROMONITORING_API_KEY server-side.
 * Without a key (local dev, static hosting) it answers with sample readings.
 */
import { clientKey, json, requireDeskUser } from "../server/session.js";

const BASE = "https://api.agromonitoring.com/agro/1.0";
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 40;
const CACHE_MS = 30 * 60 * 1000;
// Agromonitoring caps the total polygon area per account, so each pin gets a 1 km² square.
const POLYGON_HALF_KM = 0.5;
const hits = new Map();
const polygons = new Map();
const bundles = new Map();

function allow(key) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

function inIndia(lat, lon) {
  return lat >= 6 && lat <= 38 && lon >= 67 && lon <= 98;
}

function pointKey(lat, lon) {
  return `${lat.toFixed(3)},${lon.toFixed(3)}`;
}

const SAMPLE = {
  ok: false,
  sample: true,
  message: "Showing sample cultivation signals.",
  weather: {
    tempC: 28.4,
    humidity: 62,
    windMs: 2.1,
    description: "sample clear sky",
  },
  ndvi: [
    { dt: "2025-07-01", mean: 0.42 },
    { dt: "2025-08-01", mean: 0.55 },
    { dt: "2025-09-01", mean: 0.61 },
    { dt: "2025-10-01", mean: 0.48 },
  ],
  soil: { moisture: 0.22, t0C: 29.1, t10C: 27.4 },
};

function kelvinToC(k) {
  return k != null ? Number((k - 273.15).toFixed(1)) : null;
}

function squarePolygon(lat, lon, halfKm) {
  const dLat = halfKm / 110.57;
  const dLon = halfKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  const ring = [
    [lon - dLon, lat - dLat],
    [lon + dLon, lat - dLat],
    [lon + dLon, lat + dLat],
    [lon - dLon, lat + dLat],
    [lon - dLon, lat - dLat],
  ];
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [ring] },
  };
}

async function polygonId(key, lat, lon) {
  const name = `canopy-${lat.toFixed(3)}-${lon.toFixed(3)}`;
  const cached = polygons.get(name);
  if (cached) return cached;
  const listed = await fetch(`${BASE}/polygons?appid=${key}`);
  if (listed.ok) {
    const rows = await listed.json();
    const match = Array.isArray(rows) ? rows.find((row) => row?.name === name && row?.id) : null;
    if (match?.id) {
      polygons.set(name, match.id);
      return match.id;
    }
  }
  const polyRes = await fetch(`${BASE}/polygons?appid=${key}&duplicated=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, geo_json: squarePolygon(lat, lon, POLYGON_HALF_KM) }),
  });
  if (!polyRes.ok) return null;
  const poly = await polyRes.json();
  if (poly?.id) polygons.set(name, poly.id);
  return poly?.id || null;
}

async function liveBundle(key, lat, lon) {
  const weatherRes = await fetch(`${BASE}/weather?lat=${lat}&lon=${lon}&appid=${key}`);
  const weatherRaw = weatherRes.ok ? await weatherRes.json() : null;
  const polyid = await polygonId(key, lat, lon).catch(() => null);

  let soil = null;
  let ndvi = [];
  if (polyid) {
    const soilRes = await fetch(`${BASE}/soil?polyid=${polyid}&appid=${key}`);
    if (soilRes.ok) {
      const s = await soilRes.json();
      soil = {
        moisture: s.moisture ?? null,
        t0C: kelvinToC(s.t0),
        t10C: kelvinToC(s.t10),
      };
    }
    const end = Math.floor(Date.now() / 1000);
    const start = end - 120 * 24 * 3600;
    const ndviRes = await fetch(
      `${BASE}/ndvi/history?polyid=${polyid}&start=${start}&end=${end}&appid=${key}`
    );
    if (ndviRes.ok) {
      const rows = await ndviRes.json();
      ndvi = (Array.isArray(rows) ? rows : [])
        .filter((r) => r?.data?.mean != null)
        .sort((a, b) => a.dt - b.dt)
        .slice(-12)
        .map((r) => ({
          dt: new Date(r.dt * 1000).toISOString().slice(0, 10),
          mean: Number(r.data.mean.toFixed(3)),
          source: r.source,
        }));
    }
  }

  const weather = weatherRaw
    ? {
        tempC: kelvinToC(weatherRaw.main?.temp),
        humidity: weatherRaw.main?.humidity ?? null,
        windMs: weatherRaw.wind?.speed ?? null,
        description: weatherRaw.weather?.[0]?.description ?? null,
      }
    : null;

  return {
    ok: Boolean(weather || soil || ndvi.length),
    sample: false,
    fetchedAt: new Date().toISOString(),
    polyid: polyid || null,
    weather,
    soil,
    ndvi,
  };
}

async function handler(req, res) {
  const user = await requireDeskUser(req, res);
  if (!user) return;

  const url = new URL(req.url || "", "http://local");
  const action = url.searchParams.get("action") || "bundle";
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  if (action !== "bundle") {
    return json(res, 400, { ok: false, error: `unknown action ${action}` });
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inIndia(lat, lon)) {
    return json(res, 400, { ok: false, error: "lat/lon required inside India" });
  }

  const key = process.env.AGROMONITORING_API_KEY;
  if (!key) return json(res, 200, SAMPLE);

  const cacheKey = pointKey(lat, lon);
  const cached = bundles.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return json(res, 200, cached.body);
  }

  if (!allow(`user:${user.id}`) || !allow(clientKey(req))) {
    return json(res, 429, { ok: false, error: "Too many cultivation lookups. Try again in a few minutes." });
  }

  try {
    const body = await liveBundle(key, lat, lon);
    if (body.ok) bundles.set(cacheKey, { at: Date.now(), body });
    return json(res, 200, body);
  } catch {
    return json(res, 502, { ok: false, error: "Agromonitoring did not answer. Try again shortly." });
  }
}

export default handler;

export async function agroHandler(req, res) {
  return handler(req, res);
}

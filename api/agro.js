/**
 * Agromonitoring proxy — keeps AGROMONITORING_API_KEY server-side.
 * Supports: weather, soil (needs polyid), ndvi history (needs polyid), create polygon.
 */
const BASE = "https://api.agromonitoring.com/agro/1.0";
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 40;
const CACHE_MS = 30 * 60 * 1000;
const hits = new Map();
const polygons = new Map();
const bundles = new Map();

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function calledFromApp(req) {
  return String(req.headers["sec-fetch-site"] || "") === "same-origin";
}

function clientKey(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.socket?.remoteAddress || "unknown";
}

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

function squarePolygon(lat, lon, halfKm = 2) {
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
    body: JSON.stringify({ name, geo_json: squarePolygon(lat, lon, 2) }),
  });
  const poly = await polyRes.json();
  if (poly?.id) polygons.set(name, poly.id);
  return poly?.id || null;
}

async function handler(req, res) {
  if (!calledFromApp(req)) {
    return json(res, 403, { ok: false, error: "This lookup is only available from the app." });
  }
  if (!allow(clientKey(req))) {
    return json(res, 429, { ok: false, error: "Too many cultivation lookups. Try again in a few minutes." });
  }

  const url = new URL(req.url || "", "http://local");
  const action = url.searchParams.get("action") || "bundle";
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  if (action === "weather" || action === "bundle") {
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !inIndia(lat, lon)) {
      return json(res, 400, { ok: false, error: "lat/lon required inside India" });
    }
  }

  const key = process.env.AGROMONITORING_API_KEY;
  if (!key) {
    return json(res, 200, {
      ok: false,
      sample: true,
      message: "AGROMONITORING_API_KEY not configured — showing sample cultivation signals.",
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
    });
  }

  try {
    if (action === "weather") {
      const r = await fetch(`${BASE}/weather?lat=${lat}&lon=${lon}&appid=${key}`);
      const data = await r.json();
      if (!r.ok) return json(res, r.status, { ok: false, error: data });
      return json(res, 200, {
        ok: true,
        weather: {
          tempC: data.main?.temp != null ? data.main.temp - 273.15 : null,
          humidity: data.main?.humidity ?? null,
          windMs: data.wind?.speed ?? null,
          description: data.weather?.[0]?.description ?? null,
        },
      });
    }

    if (action === "bundle") {
      const cacheKey = pointKey(lat, lon);
      const cached = bundles.get(cacheKey);
      if (cached && Date.now() - cached.at < CACHE_MS) {
        return json(res, 200, cached.body);
      }

      const weatherRes = await fetch(`${BASE}/weather?lat=${lat}&lon=${lon}&appid=${key}`);
      const weatherRaw = await weatherRes.json();
      const polyid = await polygonId(key, lat, lon);

      let soil = null;
      let ndvi = [];
      if (polyid) {
        const soilRes = await fetch(`${BASE}/soil?polyid=${polyid}&appid=${key}`);
        if (soilRes.ok) {
          const s = await soilRes.json();
          soil = {
            moisture: s.moisture ?? null,
            t0C: s.t0 != null ? s.t0 - 273.15 : null,
            t10C: s.t10 != null ? s.t10 - 273.15 : null,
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
            .slice(-12)
            .map((r) => ({
              dt: new Date(r.dt * 1000).toISOString().slice(0, 10),
              mean: Number(r.data.mean.toFixed(3)),
              source: r.source,
            }));
        }
      }

      const body = {
        ok: true,
        sample: false,
        polyid: polyid || null,
        weather: weatherRes.ok
          ? {
              tempC: weatherRaw.main?.temp != null ? weatherRaw.main.temp - 273.15 : null,
              humidity: weatherRaw.main?.humidity ?? null,
              windMs: weatherRaw.wind?.speed ?? null,
              description: weatherRaw.weather?.[0]?.description ?? null,
            }
          : null,
        soil,
        ndvi,
      };
      bundles.set(cacheKey, { at: Date.now(), body });
      return json(res, 200, body);
    }

    return json(res, 400, { ok: false, error: `unknown action ${action}` });
  } catch (e) {
    return json(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
  }
}

export default handler;

export async function agroHandler(req, res) {
  return handler(req, res);
}

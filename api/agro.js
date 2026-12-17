/**
 * Agromonitoring proxy — keeps AGROMONITORING_API_KEY server-side.
 * Supports: weather, soil (needs polyid), ndvi history (needs polyid), create polygon.
 */
const BASE = "https://api.agromonitoring.com/agro/1.0";

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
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

async function handler(req, res) {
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
    const url = new URL(req.url || "", "http://local");
    const action = url.searchParams.get("action") || "bundle";
    const lat = Number(url.searchParams.get("lat"));
    const lon = Number(url.searchParams.get("lon"));

    if (action === "weather" || action === "bundle") {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return json(res, 400, { ok: false, error: "lat/lon required" });
      }
    }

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
          raw: data,
        },
      });
    }

    if (action === "bundle") {
      // Weather by point
      const weatherRes = await fetch(`${BASE}/weather?lat=${lat}&lon=${lon}&appid=${key}`);
      const weatherRaw = await weatherRes.json();

      // Create / reuse a tiny AOI polygon for NDVI + soil
      const polyBody = {
        name: `canopy-${lat.toFixed(3)}-${lon.toFixed(3)}`,
        geo_json: squarePolygon(lat, lon, 2),
      };
      const polyRes = await fetch(`${BASE}/polygons?appid=${key}&duplicated=true`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(polyBody),
      });
      const poly = await polyRes.json();
      const polyid = poly?.id;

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

      return json(res, 200, {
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
      });
    }

    if (req.method === "POST") {
      const body = await readBody(req);
      return json(res, 400, { ok: false, error: "unsupported POST", body });
    }

    return json(res, 400, { ok: false, error: `unknown action ${action}` });
  } catch (e) {
    return json(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
  }
}

export default handler;

// Node/Express-compatible
export async function agroHandler(req, res) {
  return handler(req, res);
}

/**
 * Cultivation signals for the desk. Visitors receive the built-in sample
 * readings. This route does not call an outside weather, soil, or NDVI service.
 */

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function calledFromApp(req) {
  return String(req.headers["sec-fetch-site"] || "") === "same-origin";
}

function inIndia(lat, lon) {
  return lat >= 6 && lat <= 38 && lon >= 67 && lon <= 98;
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

async function handler(req, res) {
  if (!calledFromApp(req)) {
    return json(res, 403, { ok: false, error: "This lookup is only available from the app." });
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

  if (action === "weather") {
    return json(res, 200, { ok: false, sample: true, weather: SAMPLE.weather });
  }
  if (action === "bundle") {
    return json(res, 200, SAMPLE);
  }
  return json(res, 400, { ok: false, error: `unknown action ${action}` });
}

export default handler;

export async function agroHandler(req, res) {
  return handler(req, res);
}

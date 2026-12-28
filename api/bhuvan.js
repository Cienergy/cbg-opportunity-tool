/**
 * Bhuvan helper — public WMS (no key). Returns layer catalog + GetMap URL builder.
 */
import { requireDeskUser } from "../server/session.js";

const WMS = "https://bhuvan-vec1.nrsc.gov.in/bhuvan/wms";

const LAYERS = [
  { id: "basemap:AN_LULC", label: "Andaman and Nicobar LULC", group: "cultivation" },
  { id: "basemap:AP_LULC", label: "Andhra Pradesh LULC", group: "cultivation" },
  { id: "basemap:AR_LULC", label: "Arunachal Pradesh LULC", group: "cultivation" },
  { id: "basemap:AS_LULC", label: "Assam LULC", group: "cultivation" },
  { id: "basemap:BR_LULC", label: "Bihar LULC", group: "cultivation" },
  { id: "basemap:CG1_LULC", label: "Chhattisgarh LULC", group: "cultivation" },
  { id: "basemap:CH_LULC", label: "Chandigarh LULC", group: "cultivation" },
  { id: "basemap:DL_LULC", label: "Delhi LULC", group: "cultivation" },
  { id: "basemap:GA_LULC", label: "Goa LULC", group: "cultivation" },
  { id: "basemap:GJ_LULC", label: "Gujarat LULC", group: "cultivation" },
  { id: "basemap:HR_LULC", label: "Haryana LULC", group: "cultivation" },
  { id: "basemap:HP_LULC", label: "Himachal Pradesh LULC", group: "cultivation" },
  { id: "basemap:JK_LULC", label: "Jammu and Kashmir LULC", group: "cultivation" },
  { id: "basemap:JH_LULC", label: "Jharkhand LULC", group: "cultivation" },
  { id: "basemap:KA_LULC", label: "Karnataka LULC", group: "cultivation" },
  { id: "basemap:KL_LULC", label: "Kerala LULC", group: "cultivation" },
  { id: "basemap:LD_LULC", label: "Lakshadweep LULC", group: "cultivation" },
  { id: "basemap:MP_LULC", label: "Madhya Pradesh LULC", group: "cultivation" },
  { id: "basemap:MH_LULC", label: "Maharashtra LULC", group: "cultivation" },
  { id: "basemap:MN_LULC", label: "Manipur LULC", group: "cultivation" },
  { id: "basemap:ML_LULC", label: "Meghalaya LULC", group: "cultivation" },
  { id: "basemap:MZ_LULC", label: "Mizoram LULC", group: "cultivation" },
  { id: "basemap:NL_LULC", label: "Nagaland LULC", group: "cultivation" },
  { id: "basemap:OR_LULC", label: "Odisha LULC", group: "cultivation" },
  { id: "basemap:PY_LULC", label: "Puducherry LULC", group: "cultivation" },
  { id: "basemap:PB_LULC", label: "Punjab LULC", group: "cultivation" },
  { id: "basemap:RJ_LULC", label: "Rajasthan LULC", group: "cultivation" },
  { id: "basemap:SK_LULC", label: "Sikkim LULC", group: "cultivation" },
  { id: "basemap:TN_LULC", label: "Tamil Nadu LULC", group: "cultivation" },
  { id: "basemap:TS_LULC", label: "Telangana LULC", group: "cultivation" },
  { id: "basemap:TR_LULC", label: "Tripura LULC", group: "cultivation" },
  { id: "basemap:UP_LULC", label: "Uttar Pradesh LULC", group: "cultivation" },
  { id: "basemap:UK_LULC", label: "Uttarakhand LULC", group: "cultivation" },
  { id: "basemap:WB_LULC", label: "West Bengal LULC", group: "cultivation" },
  { id: "basemap:INDIA_STATE", label: "India states", group: "admin" },
];

const ALLOWED = new Set(LAYERS.map((layer) => layer.id));
const WINDOW_MS = 60 * 1000;
const LIMIT = 240;
const hits = new Map();

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "private, max-age=300");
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

function validBbox(bbox) {
  const parts = String(bbox || "").split(",");
  if (parts.length !== 4) return false;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return false;
  const [minX, minY, maxX, maxY] = nums;
  if (!(maxX > minX && maxY > minY)) return false;
  const span = Math.max(maxX - minX, maxY - minY);
  return span > 0 && span < 2_000_000;
}

async function handler(req, res) {
  if (!(await requireDeskUser(req, res))) return;
  try {
    const url = new URL(req.url || "", "http://local");
    const action = url.searchParams.get("action") || "catalog";

    if (action === "catalog") {
      return json(res, 200, {
        ok: true,
        wms: WMS,
        layers: LAYERS,
        note: "ISRO Bhuvan public WMS — add as MapLibre raster source via GetMap tiles.",
      });
    }

    if (action === "tile-template") {
      const layer = url.searchParams.get("layer") || "basemap:MH_LULC";
      if (!ALLOWED.has(layer)) return json(res, 400, { ok: false, error: "unknown layer" });
      return json(res, 200, {
        ok: true,
        layer,
        getMap: `/api/bhuvan?action=proxy&layer=${encodeURIComponent(layer)}&bbox={bbox-epsg-3857}`,
      });
    }

    if (action === "proxy" || action === "probe") {
      if (!calledFromApp(req)) {
        return json(res, 403, { ok: false, error: "This map lookup is only available from the app." });
      }
      if (!allow(clientKey(req))) {
        return json(res, 429, { ok: false, error: "Too many map lookups. Try again shortly." });
      }
    }

    if (action === "proxy") {
      const layer = url.searchParams.get("layer") || "";
      const bbox = url.searchParams.get("bbox");
      if (!ALLOWED.has(layer)) return json(res, 400, { ok: false, error: "unknown layer" });
      if (!validBbox(bbox)) return json(res, 400, { ok: false, error: "bbox required" });
      const getMap = `${WMS}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${encodeURIComponent(layer)}&STYLES=&FORMAT=image/png&TRANSPARENT=true&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX=${encodeURIComponent(bbox)}`;
      const r = await fetch(getMap, { headers: { Accept: "image/png,*/*" } });
      const buf = Buffer.from(await r.arrayBuffer());
      res.statusCode = r.ok ? 200 : r.status;
      res.setHeader("Content-Type", r.headers.get("content-type") || "image/png");
      res.setHeader("Cache-Control", "private, max-age=3600");
      res.end(buf);
      return;
    }

    if (action === "probe") {
      const r = await fetch(`${WMS}?SERVICE=WMS&REQUEST=GetCapabilities`, {
        headers: { Accept: "application/xml,text/xml,*/*" },
      });
      const text = await r.text();
      const hasLulc = /LULC_2023/i.test(text);
      return json(res, 200, {
        ok: r.ok,
        status: r.status,
        hasLulc2023: hasLulc,
        bytes: text.length,
      });
    }

    return json(res, 400, { ok: false, error: "unknown action" });
  } catch {
    return json(res, 502, { ok: false, error: "Bhuvan did not answer. Try again shortly." });
  }
}

export default handler;
export async function bhuvanHandler(req, res) {
  return handler(req, res);
}

/**
 * Bhuvan helper — public WMS (no key). Returns layer catalog + GetMap URL builder.
 */
const WMS = "https://bhuvan-vec1.nrsc.gov.in/bhuvan/wms";

const LAYERS = [
  { id: "basemap:MH_LULC", label: "Maharashtra LULC", group: "cultivation" },
  { id: "basemap:GJ_LULC", label: "Gujarat LULC", group: "cultivation" },
  { id: "basemap:MP_LULC", label: "Madhya Pradesh LULC", group: "cultivation" },
  { id: "basemap:UP_LULC", label: "Uttar Pradesh LULC", group: "cultivation" },
  { id: "basemap:INDIA_STATE", label: "India states", group: "admin" },
];

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.end(JSON.stringify(body));
}

async function handler(req, res) {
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
      // Prefer same-origin proxy to avoid browser CORS on Bhuvan WMS.
      return json(res, 200, {
        ok: true,
        layer,
        getMap: `/api/bhuvan?action=proxy&layer=${encodeURIComponent(layer)}&bbox={bbox-epsg-3857}`,
        direct: `${WMS}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${encodeURIComponent(layer)}&STYLES=&FORMAT=image/png&TRANSPARENT=true&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}`,
      });
    }

    if (action === "proxy") {
      const layer = url.searchParams.get("layer") || "basemap:MH_LULC";
      const bbox = url.searchParams.get("bbox");
      if (!bbox) return json(res, 400, { ok: false, error: "bbox required" });
      const getMap = `${WMS}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${encodeURIComponent(layer)}&STYLES=&FORMAT=image/png&TRANSPARENT=true&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX=${encodeURIComponent(bbox)}`;
      const r = await fetch(getMap, { headers: { Accept: "image/png,*/*" } });
      const buf = Buffer.from(await r.arrayBuffer());
      res.statusCode = r.ok ? 200 : r.status;
      res.setHeader("Content-Type", r.headers.get("content-type") || "image/png");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.setHeader("Access-Control-Allow-Origin", "*");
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
  } catch (e) {
    return json(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
  }
}

export default handler;
export async function bhuvanHandler(req, res) {
  return handler(req, res);
}

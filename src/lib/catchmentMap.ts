/** Street map of the selected point and its catchment, drawn for the DPR export. */

export type CatchmentMapImage = {
  bytes: Uint8Array;
  width: number;
  height: number;
  basemapLoaded: boolean;
};

type MapPoint = {
  lat: number | null;
  lon: number | null;
  label: string;
  surplusKtpa?: number;
};

const MAP_W = 1100;
const MAP_H = 760;
const FOOTER_H = 108;
const TILE = 256;
const TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile";

function metersPerPixel(lat: number, zoom: number) {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

function worldX(lon: number, zoom: number) {
  return ((lon + 180) / 360) * TILE * 2 ** zoom;
}

function worldY(lat: number, zoom: number) {
  const sin = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * TILE * 2 ** zoom;
}

function zoomForRadius(lat: number, radiusKm: number) {
  let zoom = 12;
  while (zoom > 5) {
    const radiusPx = (radiusKm * 1000) / metersPerPixel(lat, zoom);
    if (radiusPx <= 290 && radiusPx * 2 + 80 <= MAP_H) break;
    zoom -= 1;
  }
  return zoom;
}

function loadTile(zoom: number, x: number, y: number) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = `${TILE_URL}/${zoom}/${y}/${x}`;
  });
}

function circlePoints(lat: number, lon: number, radiusKm: number, steps = 72) {
  const points: { lat: number; lon: number }[] = [];
  const earthKm = 6371;
  const lat1 = (lat * Math.PI) / 180;
  const lon1 = (lon * Math.PI) / 180;
  const angular = radiusKm / earthKm;
  for (let i = 0; i <= steps; i++) {
    const bearing = (i / steps) * 2 * Math.PI;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing)
    );
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
        Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2)
      );
    points.push({ lat: (lat2 * 180) / Math.PI, lon: (lon2 * 180) / Math.PI });
  }
  return points;
}

function drawRedPin(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-11, -16, -13, -28, 0, -34);
  ctx.bezierCurveTo(13, -28, 11, -16, 0, 0);
  ctx.closePath();
  ctx.fillStyle = "#dc2626";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -22, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
}

function canvasBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Map image was empty"))), "image/png");
  });
}

export async function renderCatchmentMap(opts: {
  lat: number;
  lon: number;
  radiusKm: number;
  talukas: MapPoint[];
  plants: MapPoint[];
}): Promise<CatchmentMapImage> {
  const zoom = zoomForRadius(opts.lat, opts.radiusKm);
  const centerX = worldX(opts.lon, zoom);
  const centerY = worldY(opts.lat, zoom);
  const left = centerX - MAP_W / 2;
  const top = centerY - MAP_H / 2;
  const x0 = Math.floor(left / TILE);
  const y0 = Math.floor(top / TILE);
  const x1 = Math.floor((left + MAP_W) / TILE);
  const y1 = Math.floor((top + MAP_H) / TILE);
  const tiles: { x: number; y: number; image: HTMLImageElement | null }[] = [];
  const jobs: Promise<void>[] = [];
  const world = 2 ** zoom;
  for (let y = y0; y <= y1; y++) {
    if (y < 0 || y >= world) continue;
    for (let x = x0; x <= x1; x++) {
      const wrapped = ((x % world) + world) % world;
      jobs.push(
        loadTile(zoom, wrapped, y).then((image) => {
          tiles.push({ x, y, image });
        })
      );
    }
  }
  await Promise.all(jobs);

  const canvas = document.createElement("canvas");
  canvas.width = MAP_W;
  canvas.height = MAP_H + FOOTER_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Map canvas is unavailable");

  ctx.fillStyle = "#e7efe8";
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  let drawn = 0;
  for (const tile of tiles) {
    if (!tile.image) continue;
    ctx.drawImage(tile.image, tile.x * TILE - left, tile.y * TILE - top);
    drawn += 1;
  }

  const project = (lat: number, lon: number) => ({
    x: worldX(lon, zoom) - left,
    y: worldY(lat, zoom) - top,
  });

  ctx.beginPath();
  circlePoints(opts.lat, opts.lon, opts.radiusKm).forEach((point, index) => {
    const screen = project(point.lat, point.lon);
    if (index === 0) ctx.moveTo(screen.x, screen.y);
    else ctx.lineTo(screen.x, screen.y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(22, 163, 74, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "#14532d";
  ctx.lineWidth = 3;
  ctx.stroke();

  let plantsDrawn = 0;
  for (const plant of opts.plants) {
    if (plant.lat == null || plant.lon == null) continue;
    const screen = project(plant.lat, plant.lon);
    if (screen.x < -8 || screen.y < -8 || screen.x > MAP_W + 8 || screen.y > MAP_H + 8) continue;
    ctx.fillStyle = "#7c2d12";
    ctx.fillRect(screen.x - 4, screen.y - 4, 8, 8);
    plantsDrawn += 1;
  }

  const ranked = [...opts.talukas]
    .filter((taluka) => taluka.lat != null && taluka.lon != null)
    .sort((a, b) => (b.surplusKtpa || 0) - (a.surplusKtpa || 0));
  for (const taluka of ranked) {
    const screen = project(taluka.lat!, taluka.lon!);
    const radius = 4 + Math.min(6, Math.sqrt(Math.max(taluka.surplusKtpa || 0, 0)) / 2);
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#15803d";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.font = "600 13px Manrope, sans-serif";
  ctx.textBaseline = "middle";
  ranked.slice(0, 8).forEach((taluka) => {
    const screen = project(taluka.lat!, taluka.lon!);
    const text = taluka.label;
    const width = ctx.measureText(text).width;
    ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.fillRect(screen.x + 8, screen.y - 9, width + 8, 18);
    ctx.fillStyle = "#14241a";
    ctx.fillText(text, screen.x + 12, screen.y);
  });

  const site = project(opts.lat, opts.lon);
  drawRedPin(ctx, site.x, site.y);

  const scaleKm = opts.radiusKm >= 80 ? 50 : opts.radiusKm >= 30 ? 20 : 10;
  const scalePx = (scaleKm * 1000) / metersPerPixel(opts.lat, zoom);
  ctx.strokeStyle = "#14241a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(24, MAP_H - 28);
  ctx.lineTo(24 + scalePx, MAP_H - 28);
  ctx.stroke();
  ctx.fillStyle = "#14241a";
  ctx.font = "600 13px Manrope, sans-serif";
  ctx.fillText(`${scaleKm} km`, 24, MAP_H - 44);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, MAP_H, MAP_W, FOOTER_H);
  ctx.fillStyle = "#14241a";
  ctx.font = "700 18px Manrope, sans-serif";
  ctx.fillText(`Catchment map · ${opts.radiusKm} km radius`, 24, MAP_H + 28);
  ctx.font = "500 14px Manrope, sans-serif";
  ctx.fillStyle = "#3d4f45";
  ctx.fillText(
    plantsDrawn > 0
      ? "Red pin: selected site. Green ring and fill: catchment. Green points: taluka surplus. Brown squares: CBG plants with coordinates."
      : "Red pin: selected site. Green ring and fill: catchment. Green points: talukas inside the radius, labelled for the largest surplus.",
    24,
    MAP_H + 54
  );
  ctx.fillText(
    drawn > 0
      ? "Basemap: Esri World Street Map · OpenStreetMap contributors."
      : "Basemap tiles did not load. The catchment circle and points are still drawn to scale.",
    24,
    MAP_H + 78
  );

  const blob = await canvasBlob(canvas);
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    width: canvas.width,
    height: canvas.height,
    basemapLoaded: drawn > 0,
  };
}

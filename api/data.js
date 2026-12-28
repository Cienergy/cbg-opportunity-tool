/**
 * GET /api/data?file=bootstrap|dataset — the desk dataset, for signed-in visitors only.
 * GET /api/data?file=summary           — headline counts for the public home page.
 */
import { json, requireDeskUser } from "../server/session.js";
import BOOTSTRAP_JSON from "../server/data/bootstrap.js";
import DATASET_JSON from "../server/data/dataset.js";

const FILES = { bootstrap: BOOTSTRAP_JSON, dataset: DATASET_JSON };
const SUMMARY_KEYS = [
  "stateCount",
  "districtCount",
  "talukaCount",
  "plantCount",
  "pelletUnitCount",
  "gaCount",
  "sugarMillCount",
  "sawmillCount",
];
let summary = null;

function publicSummary() {
  if (!summary) {
    const meta = JSON.parse(BOOTSTRAP_JSON).meta || {};
    summary = JSON.stringify({ meta: Object.fromEntries(SUMMARY_KEYS.map((key) => [key, meta[key] ?? null])) });
  }
  return summary;
}

async function handler(req, res) {
  const url = new URL(req.url || "", "http://local");
  const file = url.searchParams.get("file") || "";
  if (file === "summary") {
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.end(publicSummary());
  }
  if (!(await requireDeskUser(req, res))) return;
  const body = FILES[file];
  if (!body) return json(res, 400, { ok: false, error: "file must be summary, bootstrap or dataset" });
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(body);
}

export default handler;

export async function dataHandler(req, res) {
  return handler(req, res);
}

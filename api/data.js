/**
 * GET /api/data?file=bootstrap|dataset — the desk dataset, for signed-in visitors only.
 */
import { json, requireUser } from "../server/session.js";
import BOOTSTRAP_JSON from "../server/data/bootstrap.js";
import DATASET_JSON from "../server/data/dataset.js";

const FILES = { bootstrap: BOOTSTRAP_JSON, dataset: DATASET_JSON };

async function handler(req, res) {
  if (!requireUser(req, res)) return;
  const url = new URL(req.url || "", "http://local");
  const body = FILES[url.searchParams.get("file") || ""];
  if (!body) return json(res, 400, { ok: false, error: "file must be bootstrap or dataset" });
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(body);
}

export default handler;

export async function dataHandler(req, res) {
  return handler(req, res);
}

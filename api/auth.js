/**
 * GET  /api/auth                  → { ok, user } for the signed-in visitor, or 401
 * POST /api/auth?action=login     → { email, password } sets the session cookie
 * POST /api/auth?action=logout    → clears it
 */
import {
  accounts,
  checkPassword,
  clearSession,
  clientKey,
  json,
  readJsonBody,
  sameSiteRequest,
  sessionUser,
  setSession,
} from "../server/session.js";

const WINDOW_MS = 15 * 60 * 1000;
const LIMIT = 10;
const failures = new Map();

function blocked(key) {
  const now = Date.now();
  const recent = (failures.get(key) || []).filter((t) => now - t < WINDOW_MS);
  failures.set(key, recent);
  return recent.length >= LIMIT;
}

function recordFailure(key) {
  const recent = failures.get(key) || [];
  recent.push(Date.now());
  failures.set(key, recent);
}

async function handler(req, res) {
  const url = new URL(req.url || "", "http://local");
  const action = url.searchParams.get("action") || "session";

  if (req.method === "GET" && action === "session") {
    const user = sessionUser(req);
    if (!user) {
      return json(res, 401, { ok: false, configured: accounts().size > 0 });
    }
    return json(res, 200, { ok: true, user: { email: user } });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return json(res, 405, { ok: false, error: "Method not allowed" });
  }
  if (!sameSiteRequest(req)) {
    return json(res, 403, { ok: false, error: "Sign in from the desk itself." });
  }

  if (action === "logout") {
    clearSession(req, res);
    return json(res, 200, { ok: true });
  }

  if (action === "login") {
    if (accounts().size === 0) {
      return json(res, 503, {
        ok: false,
        error: "No desk accounts are set up yet. Add DESK_LOGINS to the app's secrets.",
      });
    }
    const key = clientKey(req);
    if (blocked(key)) {
      return json(res, 429, { ok: false, error: "Too many attempts. Try again in 15 minutes." });
    }
    const body = await readJsonBody(req);
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    if (!email || !password || !checkPassword(email, password)) {
      recordFailure(key);
      return json(res, 401, { ok: false, error: "That email and password don't match a desk account." });
    }
    failures.delete(key);
    setSession(req, res, email);
    return json(res, 200, { ok: true, user: { email } });
  }

  return json(res, 400, { ok: false, error: `unknown action ${action}` });
}

export default handler;

export async function authHandler(req, res) {
  return handler(req, res);
}

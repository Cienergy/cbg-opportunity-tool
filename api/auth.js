/**
 * GET  /api/auth                   → { ok, user } for the signed-in visitor, or 401
 * POST /api/auth?action=login      → { email, password } sets the session cookie
 * POST /api/auth?action=logout     → clears it
 * POST /api/auth?action=password   → { current, next } changes the signed-in user's password
 * POST /api/auth?action=profile    → { name } renames the signed-in user
 */
import { sql } from "../server/db.js";
import {
  accountsConfigured,
  authenticate,
  clearSession,
  clientKey,
  hashPassword,
  isOwner,
  json,
  logEvent,
  passwordProblem,
  publicUser,
  readJsonBody,
  requireUser,
  sameSiteRequest,
  sessionUser,
  setSession,
  verifyPassword,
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
    const user = await sessionUser(req);
    if (!user) return json(res, 401, { ok: false, configured: await accountsConfigured() });
    return json(res, 200, { ok: true, user: publicUser(user) });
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
    if (!(await accountsConfigured())) {
      return json(res, 503, {
        ok: false,
        error: "No desk accounts are set up yet. Add DESK_ADMIN_EMAIL and DESK_ADMIN_PASSWORD to the app's secrets.",
      });
    }
    const key = clientKey(req);
    if (blocked(key)) {
      return json(res, 429, { ok: false, error: "Too many attempts. Try again in 15 minutes." });
    }
    const body = await readJsonBody(req);
    const user = await authenticate(body?.email, String(body?.password || ""));
    if (!user) {
      recordFailure(key);
      return json(res, 401, { ok: false, error: "That email and password don't match an active desk account." });
    }
    failures.delete(key);
    await setSession(req, res, user);
    await logEvent(user.email, "signed_in", user.email);
    return json(res, 200, { ok: true, user: publicUser(user) });
  }

  if (action === "password") {
    const user = await requireUser(req, res);
    if (!user) return;
    if (isOwner(user)) {
      return json(res, 400, {
        ok: false,
        error: "The owner password is the DESK_ADMIN_PASSWORD app secret. Change it there.",
      });
    }
    const key = `pw:${user.id}`;
    if (blocked(key)) return json(res, 429, { ok: false, error: "Too many attempts. Try again in 15 minutes." });
    const body = await readJsonBody(req);
    const next = String(body?.next || "");
    if (!(await verifyPassword(String(body?.current || ""), user.password_hash))) {
      recordFailure(key);
      return json(res, 400, { ok: false, error: "Your current password is not right." });
    }
    const problem = passwordProblem(next);
    if (problem) return json(res, 400, { ok: false, error: problem });
    if (await verifyPassword(next, user.password_hash)) {
      return json(res, 400, { ok: false, error: "Pick a password different from the current one." });
    }
    const [updated] = await sql(
      `update desk_users set password_hash = $2, must_change_password = false,
         token_version = token_version + 1, updated_at = now() where id = $1 returning *`,
      [user.id, await hashPassword(next)]
    );
    failures.delete(key);
    await setSession(req, res, updated);
    await logEvent(user.email, "changed_password", user.email);
    return json(res, 200, { ok: true, user: publicUser(updated) });
  }

  if (action === "profile") {
    const user = await requireUser(req, res);
    if (!user) return;
    const body = await readJsonBody(req);
    const name = String(body?.name || "").trim().slice(0, 80);
    if (!name) return json(res, 400, { ok: false, error: "Enter your name." });
    const [updated] = await sql("update desk_users set name = $2, updated_at = now() where id = $1 returning *", [
      user.id,
      name,
    ]);
    return json(res, 200, { ok: true, user: publicUser(updated) });
  }

  return json(res, 400, { ok: false, error: `unknown action ${action}` });
}

export default handler;

export async function authHandler(req, res) {
  return handler(req, res);
}

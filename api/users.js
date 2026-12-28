/**
 * Administrators only.
 * GET  /api/users                  → { users, events }
 * POST /api/users?action=create    → { name, email, role, password? } adds a member
 * POST /api/users?action=update    → { id, name?, role?, status? }
 * POST /api/users?action=reset     → { id, password? } sets a new temporary password
 * POST /api/users?action=delete    → { id }
 * Created and reset accounts must pick their own password at the next sign-in;
 * a generated temporary password is returned once and never stored in plain text.
 */
import { sql } from "../server/db.js";
import {
  hashPassword,
  isOwner,
  json,
  logEvent,
  normalizeEmail,
  passwordProblem,
  publicUser,
  readJsonBody,
  requireAdmin,
  sameSiteRequest,
  temporaryPassword,
} from "../server/session.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = new Set(["admin", "member"]);
const STATUSES = new Set(["active", "disabled"]);

async function listUsers() {
  const rows = await sql("select * from desk_users order by is_owner desc, role, lower(name), email");
  return rows.filter((row) => !row.is_owner || isOwner(row) || row.password_hash).map(publicUser);
}

async function recentEvents() {
  const rows = await sql(
    "select id, actor_email, action, target_email, detail, created_at from desk_user_events order by created_at desc, id desc limit 40"
  );
  return rows.map((row) => ({
    id: Number(row.id),
    actor: row.actor_email,
    action: row.action,
    target: row.target_email,
    detail: row.detail,
    at: new Date(row.created_at).toISOString(),
  }));
}

async function otherActiveAdmins(excludeId) {
  const rows = await sql("select * from desk_users where role = 'admin' and status = 'active' and id <> $1", [excludeId]);
  return rows.filter((row) => isOwner(row) || (!row.is_owner && row.password_hash)).length;
}

async function loadTarget(res, id) {
  const [row] = Number.isInteger(id) ? await sql("select * from desk_users where id = $1", [id]) : [];
  if (!row) {
    json(res, 404, { ok: false, error: "That member no longer exists." });
    return null;
  }
  if (isOwner(row)) {
    json(res, 400, { ok: false, error: "The owner account is managed by the DESK_ADMIN_* app secrets." });
    return null;
  }
  return row;
}

async function handler(req, res) {
  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const url = new URL(req.url || "", "http://local");
  const action = url.searchParams.get("action") || "list";

  if (req.method === "GET" && action === "list") {
    return json(res, 200, { ok: true, users: await listUsers(), events: await recentEvents() });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return json(res, 405, { ok: false, error: "Method not allowed" });
  }
  if (!sameSiteRequest(req)) return json(res, 403, { ok: false, error: "Manage users from the desk itself." });

  const body = await readJsonBody(req);
  const id = Number(body?.id);

  if (action === "create") {
    const email = normalizeEmail(body?.email);
    const name = String(body?.name || "").trim().slice(0, 80);
    const role = String(body?.role || "member");
    if (!name) return json(res, 400, { ok: false, error: "Enter the member's name." });
    if (!EMAIL.test(email) || email.length > 200) return json(res, 400, { ok: false, error: "Enter a valid email address." });
    if (!ROLES.has(role)) return json(res, 400, { ok: false, error: "Pick Admin or Member." });
    const chosen = String(body?.password || "");
    const problem = chosen ? passwordProblem(chosen) : null;
    if (problem) return json(res, 400, { ok: false, error: problem });
    const [existing] = await sql("select id from desk_users where email = $1", [email]);
    if (existing) return json(res, 409, { ok: false, error: "Someone with that email is already a member." });
    const password = chosen || temporaryPassword();
    const [row] = await sql(
      `insert into desk_users (email, name, role, status, password_hash, must_change_password, created_by)
       values ($1, $2, $3, 'active', $4, true, $5) returning *`,
      [email, name, role, await hashPassword(password), admin.email]
    );
    await logEvent(admin.email, "added", email, role);
    return json(res, 200, {
      ok: true,
      user: publicUser(row),
      temporaryPassword: chosen ? null : password,
    });
  }

  if (action === "update") {
    const target = await loadTarget(res, id);
    if (!target) return;
    const name = body?.name === undefined ? target.name : String(body.name).trim().slice(0, 80);
    const role = body?.role === undefined ? target.role : String(body.role);
    const status = body?.status === undefined ? target.status : String(body.status);
    if (!name) return json(res, 400, { ok: false, error: "Enter the member's name." });
    if (!ROLES.has(role)) return json(res, 400, { ok: false, error: "Pick Admin or Member." });
    if (!STATUSES.has(status)) return json(res, 400, { ok: false, error: "Status must be active or disabled." });
    const self = Number(target.id) === Number(admin.id);
    if (self && (role !== target.role || status !== target.status)) {
      return json(res, 400, { ok: false, error: "You can't change your own role or access. Ask another administrator." });
    }
    const losingAdmin = target.role === "admin" && target.status === "active" && (role !== "admin" || status !== "active");
    if (losingAdmin && (await otherActiveAdmins(target.id)) === 0) {
      return json(res, 400, { ok: false, error: "Keep at least one active administrator." });
    }
    const signOut = role !== target.role || status !== target.status;
    const [row] = await sql(
      `update desk_users set name = $2, role = $3, status = $4,
         token_version = token_version + $5, updated_at = now() where id = $1 returning *`,
      [target.id, name, role, status, signOut ? 1 : 0]
    );
    if (role !== target.role) await logEvent(admin.email, "role_changed", target.email, role);
    if (status !== target.status) await logEvent(admin.email, status === "disabled" ? "disabled" : "enabled", target.email);
    if (name !== target.name) await logEvent(admin.email, "renamed", target.email, name);
    return json(res, 200, { ok: true, user: publicUser(row) });
  }

  if (action === "reset") {
    const target = await loadTarget(res, id);
    if (!target) return;
    const chosen = String(body?.password || "");
    const problem = chosen ? passwordProblem(chosen) : null;
    if (problem) return json(res, 400, { ok: false, error: problem });
    const password = chosen || temporaryPassword();
    const [row] = await sql(
      `update desk_users set password_hash = $2, must_change_password = true,
         token_version = token_version + 1, updated_at = now() where id = $1 returning *`,
      [target.id, await hashPassword(password)]
    );
    await logEvent(admin.email, "password_reset", target.email);
    return json(res, 200, { ok: true, user: publicUser(row), temporaryPassword: chosen ? null : password });
  }

  if (action === "delete") {
    const target = await loadTarget(res, id);
    if (!target) return;
    if (Number(target.id) === Number(admin.id)) {
      return json(res, 400, { ok: false, error: "You can't remove your own account." });
    }
    if (target.role === "admin" && target.status === "active" && (await otherActiveAdmins(target.id)) === 0) {
      return json(res, 400, { ok: false, error: "Keep at least one active administrator." });
    }
    await sql("delete from desk_users where id = $1", [target.id]);
    await logEvent(admin.email, "removed", target.email);
    return json(res, 200, { ok: true });
  }

  return json(res, 400, { ok: false, error: `unknown action ${action}` });
}

export default handler;

export async function usersHandler(req, res) {
  return handler(req, res);
}

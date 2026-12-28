/**
 * Desk sign-in. Accounts live in the desk_users table; the owner account comes
 * from the DESK_ADMIN_EMAIL and DESK_ADMIN_PASSWORD app secrets and can always
 * sign in, so the desk can't be locked out from the Users page. Sessions are
 * HMAC-signed cookies that carry the user's token_version, so a password reset,
 * role change or disable signs that user out everywhere.
 */
import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { sql } from "./db.js";

export const COOKIE = "desk_session";
const SESSION_DAYS = 7;
export const MIN_PASSWORD = 10;
const scryptAsync = promisify(scrypt);
const cache = globalThis;

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function ownerEmail() {
  return normalizeEmail(process.env.DESK_ADMIN_EMAIL);
}

function ownerPassword() {
  return String(process.env.DESK_ADMIN_PASSWORD || "");
}

export function ownerConfigured() {
  return ownerEmail() !== "" && ownerPassword() !== "";
}

function ownerStamp() {
  return createHash("sha256").update(`owner:${ownerPassword()}`).digest("base64url").slice(0, 16);
}

export function sameText(a, b) {
  const left = createHash("sha256").update(String(a)).digest();
  const right = createHash("sha256").update(String(b)).digest();
  return timingSafeEqual(left, right);
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64url")}$${Buffer.from(key).toString("base64url")}`;
}

const DUMMY_HASH = `scrypt$16384$8$1$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(64).toString("base64url")}`;

export async function verifyPassword(password, stored) {
  const parts = String(stored || DUMMY_HASH).split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, salt, hash] = parts;
  const expected = Buffer.from(hash, "base64url");
  const key = await scryptAsync(String(password), Buffer.from(salt, "base64url"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return Boolean(stored) && timingSafeEqual(Buffer.from(key), expected);
}

const TEMP_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function temporaryPassword() {
  const group = () => Array.from({ length: 4 }, () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

export function passwordProblem(password) {
  const value = String(password || "");
  if (value.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (value.length > 200) return "Use at most 200 characters.";
  return null;
}

async function signingKey() {
  if (cache.deskSigningKey) return cache.deskSigningKey;
  await sql("insert into desk_settings (key, value) values ('session_key', $1) on conflict (key) do nothing", [
    randomBytes(32).toString("base64url"),
  ]);
  const [row] = await sql("select value from desk_settings where key = 'session_key'");
  cache.deskSigningKey = Buffer.from(row.value, "base64url");
  return cache.deskSigningKey;
}

async function sign(payload) {
  return createHmac("sha256", await signingKey()).update(payload).digest("base64url");
}

export function isOwner(row) {
  return Boolean(row?.is_owner) && ownerConfigured() && row.email === ownerEmail();
}

export function publicUser(row) {
  return {
    id: Number(row.id),
    email: row.email,
    name: row.name || "",
    role: row.role === "admin" ? "admin" : "member",
    status: row.status === "disabled" ? "disabled" : "active",
    mustChangePassword: isOwner(row) ? false : Boolean(row.must_change_password),
    isOwner: isOwner(row),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    createdBy: row.created_by || null,
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
  };
}

export async function logEvent(actor, action, target, detail = null) {
  await sql("insert into desk_user_events (actor_email, action, target_email, detail) values ($1, $2, $3, $4)", [
    actor || null,
    action,
    target || null,
    detail,
  ]);
}

/** Signs in with the owner secret or a stored password; returns the user row or null. */
export async function authenticate(emailInput, password) {
  const email = normalizeEmail(emailInput);
  if (!email || !password) return null;
  if (ownerConfigured() && email === ownerEmail()) {
    if (!sameText(ownerPassword(), password)) return null;
    const [row] = await sql(
      `insert into desk_users (email, name, role, status, is_owner, must_change_password, password_hash, created_by, last_login_at)
       values ($1, 'Administrator', 'admin', 'active', true, false, null, 'owner secret', now())
       on conflict (email) do update set role = 'admin', status = 'active', is_owner = true,
         must_change_password = false, password_hash = null, last_login_at = now(), updated_at = now()
       returning *`,
      [email]
    );
    return row;
  }
  const [row] = await sql("select * from desk_users where email = $1", [email]);
  const ok = await verifyPassword(password, row?.password_hash);
  if (!row || !ok || row.status !== "active" || row.is_owner) return null;
  const [updated] = await sql("update desk_users set last_login_at = now() where id = $1 returning *", [row.id]);
  return updated;
}

export async function accountsConfigured() {
  if (ownerConfigured()) return true;
  const [row] = await sql("select count(*)::int as n from desk_users where status = 'active' and password_hash is not null");
  return Number(row?.n || 0) > 0;
}

function readCookie(req, name) {
  const header = String(req.headers.cookie || "");
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return "";
}

function secureRequest(req) {
  return (
    String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https" ||
    process.env.NODE_ENV === "production"
  );
}

export async function setSession(req, res, row) {
  const exp = Date.now() + SESSION_DAYS * 24 * 3600 * 1000;
  const claims = { u: Number(row.id), v: row.token_version, exp };
  if (isOwner(row)) claims.o = ownerStamp();
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const value = `${payload}.${await sign(payload)}`;
  const flags = [`${COOKIE}=${value}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${SESSION_DAYS * 24 * 3600}`];
  if (secureRequest(req)) flags.push("Secure");
  res.setHeader("Set-Cookie", flags.join("; "));
}

export function clearSession(req, res) {
  const flags = [`${COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (secureRequest(req)) flags.push("Secure");
  res.setHeader("Set-Cookie", flags.join("; "));
}

/** The signed-in user row for this request, or null. */
export async function sessionUser(req) {
  const value = readCookie(req, COOKIE);
  const dot = value.lastIndexOf(".");
  if (dot < 1) return null;
  const payload = value.slice(0, dot);
  if (!sameText(await sign(payload), value.slice(dot + 1))) return null;
  let claims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!Number.isInteger(claims?.u) || typeof claims.exp !== "number" || claims.exp < Date.now()) return null;
  const [row] = await sql("select * from desk_users where id = $1", [claims.u]);
  if (!row || row.status !== "active" || row.token_version !== claims.v) return null;
  if (row.is_owner) {
    if (!isOwner(row) || claims.o !== ownerStamp()) return null;
  } else if (!row.password_hash) {
    return null;
  }
  return row;
}

/** Answers 401 and returns null when the request has no valid session. */
export async function requireUser(req, res) {
  const user = await sessionUser(req);
  if (!user) {
    json(res, 401, { ok: false, error: "Sign in to use the desk." });
    return null;
  }
  return user;
}

/** Like requireUser, but a password change is due first. */
export async function requireDeskUser(req, res) {
  const user = await requireUser(req, res);
  if (!user) return null;
  if (publicUser(user).mustChangePassword) {
    json(res, 403, { ok: false, error: "Set your own password first.", mustChangePassword: true });
    return null;
  }
  return user;
}

export async function requireAdmin(req, res) {
  const user = await requireDeskUser(req, res);
  if (!user) return null;
  if (user.role !== "admin") {
    json(res, 403, { ok: false, error: "Only administrators can manage users." });
    return null;
  }
  return user;
}

/** Refuses state-changing requests that another site's page could send. */
export function sameSiteRequest(req) {
  const site = String(req.headers["sec-fetch-site"] || "");
  if (site) return site === "same-origin" || site === "none";
  const origin = String(req.headers.origin || "");
  return Boolean(origin) && origin !== "null";
}

export function clientKey(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.socket?.remoteAddress || "unknown";
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1024) return {};
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    return {};
  }
}

/**
 * Desk sign-in: accounts come from the DESK_LOGINS secret, one
 * `email:password` per line (or comma-separated). Sessions are HMAC-signed
 * cookies whose key is derived from DESK_LOGINS, so editing the account list
 * signs everyone out.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE = "desk_session";
const SESSION_DAYS = 7;

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

export function accounts() {
  const raw = process.env.DESK_LOGINS || "";
  const list = new Map();
  for (const entry of raw.split(/[\n,]+/)) {
    const at = entry.indexOf(":");
    if (at < 1) continue;
    const email = entry.slice(0, at).trim().toLowerCase();
    const password = entry.slice(at + 1).trim();
    if (email && password) list.set(email, password);
  }
  return list;
}

function signingKey() {
  return createHash("sha256")
    .update(`desk-session:${process.env.DESK_LOGINS || ""}`)
    .digest();
}

function sign(payload) {
  return createHmac("sha256", signingKey()).update(payload).digest("base64url");
}

function sameText(a, b) {
  const left = createHash("sha256").update(String(a)).digest();
  const right = createHash("sha256").update(String(b)).digest();
  return timingSafeEqual(left, right);
}

export function checkPassword(email, password) {
  const list = accounts();
  const expected = list.get(String(email || "").trim().toLowerCase());
  // Compare against a dummy when the email is unknown so timing doesn't reveal accounts.
  const ok = sameText(expected ?? "\u0000no-account", password || "");
  return Boolean(expected) && ok;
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

export function setSession(req, res, email) {
  const exp = Date.now() + SESSION_DAYS * 24 * 3600 * 1000;
  const payload = Buffer.from(JSON.stringify({ e: email, exp })).toString("base64url");
  const value = `${payload}.${sign(payload)}`;
  const flags = [
    `${COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_DAYS * 24 * 3600}`,
  ];
  if (secureRequest(req)) flags.push("Secure");
  res.setHeader("Set-Cookie", flags.join("; "));
}

export function clearSession(req, res) {
  const flags = [`${COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (secureRequest(req)) flags.push("Secure");
  res.setHeader("Set-Cookie", flags.join("; "));
}

/** The signed-in email for this request, or null. */
export function sessionUser(req) {
  const value = readCookie(req, COOKIE);
  const dot = value.lastIndexOf(".");
  if (dot < 1) return null;
  const payload = value.slice(0, dot);
  const mac = value.slice(dot + 1);
  if (!sameText(sign(payload), mac)) return null;
  try {
    const { e, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof e !== "string" || typeof exp !== "number" || exp < Date.now()) return null;
    if (!accounts().has(e)) return null;
    return e;
  } catch {
    return null;
  }
}

/** Answers 401 and returns null when the request has no valid session. */
export function requireUser(req, res) {
  const user = sessionUser(req);
  if (!user) {
    json(res, 401, { ok: false, error: "Sign in to use the desk." });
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

/**
 * One query module for the desk: Postgres when DATABASE_URL is set (the
 * published app), PGlite in `.pglite/` otherwise (this machine and local dev).
 */
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
// The platform sets CURSOR_APP_ID wherever the app is published, and nowhere else.
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
// On globalThis: Vite reloads server modules on edits, and every copy must share one database.
const cache = globalThis;

export async function sql(text, params = []) {
  if (databaseUrl !== "") {
    cache.deskDbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await cache.deskDbPool.query(text, params)).rows;
  }
  const building = process.env.npm_lifecycle_event === "build";
  if (published && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  cache.deskDbLocal ??= startLocal().catch((error) => {
    cache.deskDbLocal = undefined;
    throw error;
  });
  return (await (await cache.deskDbLocal).query(text, params)).rows;
}

async function startLocal() {
  const { PGlite } = await import("@electric-sql/pglite");
  // Two processes writing one PGlite folder corrupt it, so production servers get a fresh in-memory database.
  const db = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set((await db.query("select name from schema_migrations")).rows.map((r) => r.name));
    const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}

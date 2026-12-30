import "server-only";
import path from "node:path";
import { env } from "../env";
import { pgliteDriver, postgresDriver, run, type Driver, type Query } from "./driver";
import { migrate } from "./migrate";

// Survives Next's per-route bundles and hot reloads: PGlite must only be opened once.
const g = globalThis as unknown as { __pfdb?: Promise<Driver> };

/** Folder for the local database and files. */
export const dataDir = () => path.resolve(/* turbopackIgnore: true */ env().PRINTFORGE_DATA_DIR ?? ".data");

/** Connects to the right database; local mode also prepares it. */
async function open(): Promise<Driver> {
  if (env().mode === "supabase") return postgresDriver(env().DATABASE_URL!);
  const { mkdir } = await import("node:fs/promises");
  await mkdir(dataDir(), { recursive: true });
  const d = await pgliteDriver(path.join(dataDir(), "pg"));
  await migrate(d, { shim: true });
  const { seedIfEmpty } = await import("./seed");
  await seedIfEmpty(d);
  return d;
}
/** The shared database connection. */
export function driver(): Promise<Driver> {
  return (g.__pfdb ??= open().catch((e) => {
    g.__pfdb = undefined;
    throw e;
  }));
}
/** Tests inject their own database here. */
export function setDriver(d: Driver) {
  g.__pfdb = Promise.resolve(d);
}

/** Runs queries as a visitor. */
export const asAnon = async <T>(fn: (q: Query) => Promise<T>) => run(await driver(), { role: "anon" }, fn);
/** Runs queries as a customer or administrator, limited by access rules. */
export const asUser = async <T>(userId: string, fn: (q: Query) => Promise<T>) =>
  run(await driver(), { role: "authenticated", userId }, fn);
/** Bypasses RLS. Authorise the caller first. Never nest inside another transaction. */
export const asService = async <T>(fn: (q: Query) => Promise<T>) =>
  run(await driver(), { role: "service" }, fn);
export type { Query };

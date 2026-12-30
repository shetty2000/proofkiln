/**
 * Database access. Two drivers, one SQL dialect:
 *   local    → PGlite (Postgres compiled to WASM) persisted in .data/, nothing to install
 *   supabase → postgres.js over DATABASE_URL
 *
 * Every query runs inside a transaction that first assumes a Postgres role, so the RLS
 * policies in supabase/migrations apply to ordinary reads in both modes. Only asService()
 * bypasses them, and callers must have authorised the user before using it.
 *
 * JSON parameters: pass JSON.stringify(x) and cast `$n::text::jsonb`. Both drivers
 * re-encode strings bound directly to jsonb.
 */
export type Query = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;
/** What both database drivers can do. */
export interface Driver {
  transaction<T>(fn: (q: Query) => Promise<T>): Promise<T>;
  /** multi-statement script, no parameters */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

/** Embedded Postgres for local use. */
export async function pgliteDriver(dataDir?: string): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto");
  const db = await PGlite.create({ dataDir, extensions: { pgcrypto } });
  return {
    transaction: (fn) =>
      db.transaction((tx) =>
        fn(async (text, params) => (await tx.query(text, params)).rows as never),
      ) as never,
    exec: async (sql) => {
      await db.exec(sql);
    },
    close: () => db.close(),
  };
}

/** Connection to a real Postgres server. */
export async function postgresDriver(url: string): Promise<Driver> {
  const { default: postgres } = await import("postgres");
  // prepare:false keeps Supabase's transaction pooler (port 6543) happy.
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(url).hostname);
  const sql = postgres(url, {
    ssl: isLocal ? false : "require",
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
    onnotice: () => {},
  });
  return {
    transaction: (fn) =>
      sql.begin((tx) =>
        fn(async (text, params) => (await tx.unsafe(text, params as never[])) as never),
      ) as never,
    exec: async (s) => {
      await sql.unsafe(s).simple();
    },
    close: () => sql.end({ timeout: 5 }),
  };
}

/** Who a query runs as. */
export type Identity = { role: "anon" } | { role: "authenticated"; userId: string } | { role: "service" };

/** Runs queries in a transaction as the given identity, with access rules applied. */
export function run<T>(driver: Driver, who: Identity, fn: (q: Query) => Promise<T>): Promise<T> {
  return driver.transaction(async (q) => {
    if (who.role !== "service") {
      await q("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify(
          who.role === "authenticated" ? { sub: who.userId, role: "authenticated" } : { role: "anon" },
        ),
      ]);
      await q(`set local role ${who.role === "authenticated" ? "authenticated" : "anon"}`);
    }
    return fn(q);
  });
}

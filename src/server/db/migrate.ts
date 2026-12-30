import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Driver } from "./driver";

/**
 * Applies supabase/migrations in order. Uses the Supabase CLI's own bookkeeping table, so
 * `supabase db push` and `npm run db:migrate` can be mixed freely.
 */
export async function migrate(
  driver: Driver,
  opts: { shim: boolean; root?: string; log?: (s: string) => void },
) {
  const root = opts.root ?? process.cwd();
  if (opts.shim)
    await driver.exec(await readFile(path.join(root, "supabase/local/00_supabase_shim.sql"), "utf8"));
  await driver.exec(`create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);`);
  const dir = path.join(root, "supabase/migrations");
  const applied = new Set(
    (
      await driver.transaction((q) =>
        q<{ version: string }>("select version from supabase_migrations.schema_migrations"),
      )
    ).map((r) => r.version),
  );
  let count = 0;
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".sql")).sort()) {
    const [version, ...rest] = f.replace(/\.sql$/, "").split("_");
    if (applied.has(version)) continue;
    const sql = await readFile(path.join(dir, f), "utf8");
    await driver
      .exec(
        `begin;\n${sql}\ninsert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${rest.join("_")}');\ncommit;`,
      )
      .catch(async (e) => {
        await driver.exec("rollback").catch(() => {});
        throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
      });
    opts.log?.(`applied ${f}`);
    count++;
  }
  return count;
}

/**
 * npm run db:setup    migrations + starter catalogue (works for local and Supabase)
 * npm run db:migrate  migrations only
 */
import { flag, loadEnv } from "./lib";
loadEnv();
/** Prepares whichever database is configured. */
async function main() {
  const { env } = await import("../src/server/env");
  const { driver } = await import("../src/server/db");
  const { migrate } = await import("../src/server/db/migrate");
  const { seedCatalogue } = await import("../src/server/db/seed");
  console.log(`Backend: ${env().mode}`);
  const d = await driver(); // local mode migrates and seeds itself on open
  if (env().mode === "supabase") {
    const n = await migrate(d, { shim: false, log: (s) => console.log("  " + s) });
    console.log(n ? `${n} migration(s) applied` : "Database already up to date");
    if (!flag("migrate-only"))
      console.log(
        (await seedCatalogue(d)) ? "Starter catalogue loaded" : "Catalogue already has data, nothing seeded",
      );
  } else console.log("Local database ready in .data/");
  await d.close();
}
main().then(
  () => process.exit(0),
  (e) => {
    console.error("\nSetup failed:", e.message);
    process.exit(1);
  },
);

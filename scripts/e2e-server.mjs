// Production server on an empty local database, so tests never touch real or development data.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const port = process.argv[2] ?? "3210";
const dir = mkdtempSync(path.join(tmpdir(), "printforge-e2e-"));
if (!existsSync(".next/BUILD_ID")) {
  console.error("Run `npm run build` first");
  process.exit(1);
}
// Empty strings, not missing keys: this also overrides anything in .env.local.
const env = {
  ...process.env,
  PRINTFORGE_DATA_DIR: dir,
  NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`,
  NEXT_PUBLIC_SUPABASE_URL: "",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
  SUPABASE_SECRET_KEY: "",
  DATABASE_URL: "",
  EMAIL_PROVIDER: "log",
};
const p = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", port], {
  stdio: "inherit",
  env,
});
const stop = () => {
  p.kill();
  rmSync(dir, { recursive: true, force: true });
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
p.on("exit", (c) => process.exit(c ?? 0));

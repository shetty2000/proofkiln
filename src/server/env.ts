import "server-only";
import { z } from "zod";

/** An optional setting; blank counts as not set. */
const opt = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);
/** All settings the server reads. */
const schema = z.object({
  NEXT_PUBLIC_SITE_URL: opt,
  NEXT_PUBLIC_SUPABASE_URL: opt,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: opt,
  SUPABASE_SECRET_KEY: opt,
  DATABASE_URL: opt,
  EMAIL_PROVIDER: z.enum(["log", "resend"]).catch("log"),
  RESEND_API_KEY: opt,
  EMAIL_FROM: opt,
  PRINTFORGE_DATA_DIR: opt,
  VERCEL: opt,
  VERCEL_PROJECT_PRODUCTION_URL: opt,
});

/** Which backend is in use. */
export type BackendMode = "local" | "supabase";

/** Reads and checks the settings. */
function load() {
  const e = schema.parse(process.env);
  const supa = {
    NEXT_PUBLIC_SUPABASE_URL: e.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: e.SUPABASE_SECRET_KEY,
    DATABASE_URL: e.DATABASE_URL,
  };
  const missing = Object.entries(supa)
    .filter(([, v]) => !v)
    .map(([k]) => k);
  // Half a configuration is a mistake, not a mode: fail loudly instead of quietly using local data.
  if (missing.length > 0 && missing.length < 4)
    throw new Error(
      `Supabase is only partly configured. Missing: ${missing.join(", ")}. Set all four, or none to run locally.`,
    );
  const mode: BackendMode = missing.length ? "local" : "supabase";
  if (mode === "local" && e.VERCEL)
    throw new Error(
      "Vercel deployments need Supabase: set the four Supabase variables. The local database does not persist there.",
    );
  return { ...e, mode };
}
/** Settings after the first read. */
let cached: ReturnType<typeof load> | null = null;
/** The server's settings. */
export const env = () => (cached ??= load());
/** Public address of the site, without a trailing slash. */
export const siteUrl = () => {
  const e = env();
  return (
    e.NEXT_PUBLIC_SITE_URL ??
    (e.VERCEL_PROJECT_PRODUCTION_URL ? `https://${e.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
  ).replace(/\/$/, "");
};

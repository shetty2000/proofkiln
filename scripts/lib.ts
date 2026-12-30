import { existsSync } from "node:fs";
/** Next loads .env.local by itself; plain scripts have to ask. */
export function loadEnv() {
  for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
}
/** Reads --name value. Some PowerShell versions swallow npm's "--", and npm then hands the option over as an environment variable. */
export const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : process.env[`npm_config_${n}`];
};
/** Whether --name was given. */
export const flag = (n: string) =>
  process.argv.includes(`--${n}`) || process.env[`npm_config_${n}`] === "true";

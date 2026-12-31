/**
 * npm run admin:create you@example.com
 *
 * Optional: --name "Your Name", and --customer for an ordinary account.
 *
 * The only way to get the first administrator. Needs the server secrets, so nobody can do it
 * from the website. An existing account is promoted; a new one gets a random password that
 * is printed once and stored nowhere.
 */
import { randomBytes } from "node:crypto";
import { arg, flag, loadEnv } from "./lib";
loadEnv();
/** Creates or promotes the account named on the command line. */
async function main() {
  // PowerShell can drop the "--", so the address is accepted wherever it stands on the line.
  const email = [arg("email"), ...process.argv.slice(2)].find((a) => a?.includes("@"))?.toLowerCase();
  const role = flag("customer") ? "customer" : "admin";
  // npm passes a bare "true" when PowerShell dropped the "--"; that is not a name.
  const given = arg("name");
  const name = given && given !== "true" ? given : role === "admin" ? "Administrator" : "Test Customer";
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error("Usage: npm run admin:create you@example.com");
  const { env } = await import("../src/server/env");
  console.log(env().mode === "supabase" ? "Using Supabase (.env.local)" : "Using the local database");
  const { asService, driver } = await import("../src/server/db");
  const { provisionUser } = await import("../src/server/auth/provision");
  const [u] = await asService((q) =>
    q<{ id: string }>("select id from profiles where lower(email) = $1", [email]),
  );
  let id = u?.id;
  let password = "";
  if (!id) {
    password = randomBytes(12).toString("base64url");
    id = await provisionUser({ email, password, full_name: name });
  }
  await asService((q) => q("update profiles set role = $2, status = 'active' where id = $1", [id, role]));
  await asService((q) =>
    q(
      "insert into audit_logs (action, entity, entity_id, detail) values ('role.provisioned', 'profile', $1, $2::text::jsonb)",
      [id, JSON.stringify({ role, via: "script" })],
    ),
  );
  console.log(
    password
      ? `Created ${role} account\n  Email:    ${email}\n  Password: ${password}\nSave this password now. It is not shown again.\nLog in at ${role === "admin" ? "/admin" : "/login"}`
      : `${email} is now: ${role}. Log in at ${role === "admin" ? "/admin" : "/login"} with the password this account already has.`,
  );
  await (await driver()).close();
}
main().then(
  () => process.exit(0),
  (e) => {
    console.error("\nFailed:", e.message);
    process.exit(1);
  },
);

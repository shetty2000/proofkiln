/**
 * npm run admin:create -- --email you@example.com --name "Your Name"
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
  const email = arg("email")?.toLowerCase();
  const name = arg("name") ?? "Administrator";
  const role = flag("customer") ? "customer" : "admin";
  if (!email || !/^\S+@\S+\.\S+$/.test(email))
    throw new Error('Usage: npm run admin:create -- --email you@example.com --name "Your Name"');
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
      ? `Created ${role} account\n  Email:    ${email}\n  Password: ${password}\nSave this password now. It is not shown again.`
      : `${email} is now: ${role}`,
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

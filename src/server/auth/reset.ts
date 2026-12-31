import "server-only";
/**
 * Permission to set a new password, given for following a reset link. It is separate from logging in:
 * the browser gets a one-use ticket that no page or endpoint accepts except the password form.
 */
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { asService } from "../db";
import { siteUrl } from "../env";

/** Name of the ticket cookie. */
const COOKIE = "pf_reset";
/** How long a ticket lasts after the link is opened, in seconds. */
const LIFETIME = 10 * 60;
/** Only the hash is stored, so a copy of the database cannot be used to change a password. */
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

/** Gives this browser a ticket for one account. Any earlier ticket for the account stops working. */
export async function giveTicket(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await asService(async (q) => {
    await q("delete from password_resets where user_id = $1 or expires_at < now()", [userId]);
    await q(
      "insert into password_resets (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(secs => $3::int))",
      [sha(token), userId, LIFETIME],
    );
  });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: siteUrl().startsWith("https"),
    path: "/",
    maxAge: LIFETIME,
  });
}
/** The account this browser may set a password for, or null. */
export async function ticketFor(): Promise<{ email: string } | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [r] = await asService((q) =>
    q<{ email: string }>(
      "select p.email from password_resets r join profiles p on p.id = r.user_id where r.token_hash = $1 and r.used_at is null and r.expires_at > now()",
      [sha(token)],
    ),
  );
  return r ?? null;
}
/** Uses the ticket. Two requests at once cannot both succeed. Returns the account id, or null. */
export async function spendTicket(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [r] = await asService((q) =>
    q<{ user_id: string }>(
      "update password_resets set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning user_id",
      [sha(token)],
    ),
  );
  return r?.user_id ?? null;
}
/** Makes the ticket usable again, when the new password was refused and has to be chosen again. */
export async function returnTicket(userId: string) {
  await asService((q) => q("update password_resets set used_at = null where user_id = $1", [userId]));
}
/** Throws the ticket away. */
export async function dropTicket() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await asService((q) => q("delete from password_resets where token_hash = $1", [sha(token)]));
  jar.delete(COOKIE);
}

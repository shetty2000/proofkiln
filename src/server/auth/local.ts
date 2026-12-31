/** Local auth adapter: scrypt passwords and revocable, hashed session tokens in the embedded database. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { asService } from "../db";
import { conflict } from "../http/errors";

/** Password hashing function. */
const kdf = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
/** Hashes a token, so stored tokens cannot be used if they leak. */
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
/** Session length in seconds. */
const WEEK = 7 * 24 * 3600;

/** Hashes a password with a random salt. */
export async function hashPassword(p: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await kdf(p, salt, 64)).toString("base64")}`;
}
/** Compares a password with its hash in constant time. */
async function check(p: string, stored: string) {
  const [, salt, hash] = stored.split("$");
  const want = Buffer.from(hash, "base64");
  return timingSafeEqual(want, await kdf(p, Buffer.from(salt, "base64"), want.length));
}
/** Hash used for unknown emails, so both cases take equally long. */
const DUMMY = `scrypt$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(64).toString("base64")}`;

/** Creates a login; its profile is added by a database trigger. */
export async function createUser(
  email: string,
  password: string,
  meta: { full_name: string; company: string },
): Promise<string> {
  const hash = await hashPassword(password);
  const rows = await asService((q) =>
    q<{ id: string }>(
      "insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1, $2, $3::text::jsonb) on conflict (email) do nothing returning id",
      [email.toLowerCase(), hash, JSON.stringify(meta)],
    ),
  );
  if (!rows[0]) throw conflict("An account with this email already exists", "EMAIL_TAKEN");
  return rows[0].id;
}
/** Returns the user id if the details are right. */
export async function verifyPassword(email: string, password: string): Promise<string | null> {
  const [u] = await asService((q) =>
    q<{ id: string; encrypted_password: string }>(
      "select id, encrypted_password from auth.users where email = $1",
      [email.toLowerCase()],
    ),
  );
  // Hash either way so response time does not reveal which emails exist.
  const good = await check(password, u?.encrypted_password ?? DUMMY);
  return u && good ? u.id : null;
}
/** Creates a session and returns its token. */
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await asService(async (q) => {
    await q("delete from local_auth.sessions where expires_at < now()");
    await q(
      "insert into local_auth.sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(secs => $3::int))",
      [sha(token), userId, WEEK],
    );
  });
  return { token, maxAge: WEEK };
}
/** Finds who a session token belongs to. */
export async function userIdForToken(token: string): Promise<string | null> {
  const [s] = await asService((q) =>
    q<{ user_id: string }>(
      "select user_id from local_auth.sessions where token_hash = $1 and expires_at > now()",
      [sha(token)],
    ),
  );
  return s?.user_id ?? null;
}
/** Ends one session. */
export const revokeSession = (token: string) =>
  asService((q) => q("delete from local_auth.sessions where token_hash = $1", [sha(token)]));

/** Creates a password reset token that lasts an hour. */
export async function createResetToken(email: string) {
  const token = randomBytes(32).toString("base64url");
  return asService(async (q) => {
    const [u] = await q<{ id: string }>("select id from auth.users where email = $1", [email.toLowerCase()]);
    if (!u) return null;
    await q(
      "insert into local_auth.reset_tokens (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')",
      [sha(token), u.id],
    );
    return { userId: u.id, token };
  });
}
/** Uses the token of a reset link once. Returns whose it is, or null. */
export async function takeResetToken(token: string): Promise<string | null> {
  const [t] = await asService((q) =>
    q<{ user_id: string }>(
      "update local_auth.reset_tokens set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning user_id",
      [sha(token)],
    ),
  );
  return t?.user_id ?? null;
}
/** Stores a new password and ends all of the person's sessions. */
export async function setPassword(userId: string, password: string) {
  const hash = await hashPassword(password);
  await asService(async (q) => {
    await q("update auth.users set encrypted_password = $2 where id = $1", [userId, hash]);
    await q("delete from local_auth.sessions where user_id = $1", [userId]);
  });
}

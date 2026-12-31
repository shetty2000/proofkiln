import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asService } from "../db";
import { env, siteUrl } from "../env";
import { AppError, badRequest, conflict } from "../http/errors";
import * as local from "./local";
import { dropTicket, giveTicket, returnTicket, spendTicket } from "./reset";
import { supabaseServer } from "./supabase";
import { supabaseAdmin } from "./supabase-admin";

/** The logged-in person. */
export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  company: string;
  billing: Record<string, string>;
  role: "customer" | "admin";
  status: "active" | "suspended";
  created_at: string;
}
/** Name of the local session cookie. */
const COOKIE = "pf_session";
/** Safe settings for the session cookie. */
const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: siteUrl().startsWith("https"),
  path: "/",
  maxAge,
});

/** The logged-in, active user, or null. Role comes from the database on every request, never from the token. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  let id: string | null = null;
  /** When the person last proved who they are, in seconds. Renewing a session does not change it. */
  let since = Infinity;
  if (env().mode === "supabase") {
    // Checks the token's signature here, against the project's public key, so no call to Supabase is needed.
    const { data } = await (await supabaseServer()).auth.getClaims();
    id = data?.claims.sub ?? null;
    if (data) since = loginTime(data.claims);
  } else {
    const token = (await cookies()).get(COOKIE)?.value;
    id = token ? await local.userIdForToken(token) : null;
  }
  if (!id) return null;
  const [u] = await asService((q) =>
    q<SessionUser & { cutoff: number }>(
      "select id, email, full_name, phone, company, billing, role, status, created_at, coalesce(extract(epoch from password_changed_at), 0)::float8 as cutoff from profiles where id = $1",
      [id],
    ),
  );
  if (!u || u.status !== "active") return null;
  const { cutoff, ...user } = u;
  // Logins from before the last password change are over. Tokens count in whole seconds.
  if (since < Math.floor(cutoff)) return null;
  return { ...user, created_at: new Date(u.created_at).toISOString() };
});
/** The time of the latest login recorded in a token. */
function loginTime(claims: { iat: number; amr?: unknown }): number {
  const times = Array.isArray(claims.amr)
    ? claims.amr.map((m) => Number((m as { timestamp?: number })?.timestamp)).filter(Number.isFinite)
    : [];
  return times.length ? Math.max(...times) : claims.iat;
}

/** For pages: returns the user, or redirects to log in. */
export async function requirePageUser(next: string): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}
/** For pages: returns the administrator. Anyone else is asked to log in as one. */
export async function requirePageAdmin(next = "/admin"): Promise<SessionUser> {
  const u = await requirePageUser(next);
  if (u.role !== "admin") redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}

/** Creates an account and logs it in where possible. */
export async function register(i: {
  email: string;
  password: string;
  full_name: string;
  company: string;
}): Promise<{ needsConfirmation: boolean; userId: string }> {
  if (env().mode === "supabase") {
    const { data, error } = await (
      await supabaseServer()
    ).auth.signUp({
      email: i.email,
      password: i.password,
      options: {
        data: { full_name: i.full_name, company: i.company },
        emailRedirectTo: `${siteUrl()}/api/auth/callback?next=/account`,
      },
    });
    if (error)
      throw error.code === "user_already_exists"
        ? conflict("An account with this email already exists", "EMAIL_TAKEN")
        : badRequest(error.message);
    // With confirmations on, Supabase answers a duplicate sign-up with an identity-less user.
    if (!data.user || data.user.identities?.length === 0)
      throw conflict("An account with this email already exists", "EMAIL_TAKEN");
    return { needsConfirmation: !data.session, userId: data.user.id };
  }
  const id = await local.createUser(i.email, i.password, { full_name: i.full_name, company: i.company });
  await startLocalSession(id);
  return { needsConfirmation: false, userId: id };
}

/** Starts a session in local mode. */
async function startLocalSession(userId: string) {
  const { token, maxAge } = await local.createSession(userId);
  (await cookies()).set(COOKIE, token, cookieOpts(maxAge));
}

/**
 * Checks the details and starts a session. With `adminOnly`, used by the console's own login page, a
 * customer account is turned away before any session reaches the browser.
 */
export async function login(
  email: string,
  password: string,
  { adminOnly = false } = {},
): Promise<{ role: string }> {
  const wrong = new AppError(401, "BAD_CREDENTIALS", "Email or password is incorrect");
  if (env().mode === "supabase") {
    const { data, error } = await (
      await supabaseServer({ keep: false })
    ).auth.signInWithPassword({ email, password });
    if (error)
      throw error.code === "email_not_confirmed"
        ? new AppError(403, "EMAIL_NOT_CONFIRMED", "Confirm your email first. Check your inbox for the link")
        : wrong;
    const { access_token, refresh_token } = data.session;
    const role = await roleOf(data.user.id, () => endSession(access_token), adminOnly);
    // Everything is in order: only now does the browser get the session.
    const kept = await (await supabaseServer()).auth.setSession({ access_token, refresh_token });
    if (kept.error) throw new AppError(502, "LOGIN_FAILED", "The login did not finish. Try again");
    return { role };
  }
  const found = await local.verifyPassword(email, password);
  if (!found) throw wrong;
  const role = await roleOf(found, async () => {}, adminOnly);
  await startLocalSession(found);
  return { role };
}
/** The role of an account that may log in. Otherwise ends the attempt with the reason. */
async function roleOf(id: string, undo: () => Promise<void>, adminOnly: boolean): Promise<string> {
  const [p] = await asService((q) =>
    q<{ role: string; status: string }>("select role, status from profiles where id = $1", [id]),
  );
  if (!p || p.status !== "active") {
    await undo();
    throw new AppError(403, "SUSPENDED", "This account is suspended. Contact us for help");
  }
  if (adminOnly && p.role !== "admin") {
    await undo();
    throw new AppError(
      403,
      "NOT_ADMIN",
      "This is not an administrator account. Use the customer log in instead",
    );
  }
  return p.role;
}

/** Ends the session on this device. */
export async function logout() {
  if (env().mode === "supabase") {
    await (await supabaseServer()).auth.signOut({ scope: "local" });
    return;
  }
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await local.revokeSession(t);
  jar.delete(COOKIE);
}

/** Returns the reset link in local mode so the caller can log the email; Supabase sends its own. */
export async function requestReset(email: string): Promise<{ userId: string; link: string } | null> {
  if (env().mode === "supabase") {
    const { error } = await (
      await supabaseServer()
    ).auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl()}/api/auth/callback?next=/reset-password`,
    });
    if (error && error.status === 429)
      throw new AppError(429, "RATE_LIMITED", "Too many reset emails. Wait a few minutes");
    if (error) throw new AppError(502, "EMAIL_FAILED", "The reset email could not be sent. Try again later");
    return null;
  }
  const r = await local.createResetToken(email);
  return r && { userId: r.userId, link: `${siteUrl()}/api/auth/callback?reset=${r.token}` };
}

/** What an email link turned out to be. */
export type LinkResult = "reset" | "confirmed" | "wrong-browser" | "invalid";

/**
 * Finishes an email link. No link logs anyone in: a reset link gives a ticket to choose a password, and a
 * confirmation link only confirms the address. Sessions that Supabase makes on the way are ended here.
 */
export async function followLink(i: {
  code?: string;
  localToken?: string;
  reset: boolean;
}): Promise<LinkResult> {
  if (env().mode === "local") {
    const id = i.localToken ? await local.takeResetToken(i.localToken) : null;
    if (!id) return "invalid";
    await logout();
    await giveTicket(id);
    return "reset";
  }
  if (!i.code) return "invalid";
  const { data, error } = await (await supabaseServer({ keep: false })).auth.exchangeCodeForSession(i.code);
  // Supabase only adds a code after accepting the link, so a new address is confirmed even if this fails.
  if (error || !data.session) return i.reset ? "wrong-browser" : "confirmed";
  await endSession(data.session.access_token);
  if (!i.reset) return "confirmed";
  await logout();
  await giveTicket(data.user.id);
  return "reset";
}

/**
 * Finishes an email link sent from the Supabase dashboard. It carries a session instead of a code; that
 * session is checked, ended, and exchanged for a ticket.
 */
export async function followDashboardLink(accessToken: string) {
  const expired = new AppError(401, "LINK_EXPIRED", "That email link has expired. Ask for a new one");
  if (env().mode !== "supabase") throw expired;
  const { data, error } = await supabaseAdmin().auth.getUser(accessToken);
  if (error || !data.user) throw expired;
  // A session made with a password did not come from an email, and must not open a way round that password.
  const claims = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString());
  if (JSON.stringify(claims.amr ?? "password").includes("password")) throw expired;
  await endSession(accessToken);
  await logout();
  await giveTicket(data.user.id);
}
/** Ends one Supabase session. */
async function endSession(accessToken: string) {
  const { error } = await supabaseAdmin().auth.admin.signOut(accessToken, "local");
  if (error) console.error("[auth] session not ended", error.message);
}

/** Stores a new password and ends every login of the account, on every device. */
async function storePassword(userId: string, password: string) {
  if (env().mode === "supabase") {
    const { error } = await supabaseAdmin().auth.admin.updateUserById(userId, { password });
    if (error) throw badRequest(error.message, { fields: { password: error.message } });
  } else await local.setPassword(userId, password);
  await asService((q) => q("update profiles set password_changed_at = now() where id = $1", [userId]));
}

/** Sets a new password with the ticket from a reset link. The person still has to log in afterwards. */
export async function resetPassword(password: string): Promise<string> {
  const id = await spendTicket();
  if (!id)
    throw badRequest(
      "This reset link has expired or was already used. Ask for a new one",
      undefined,
      "RESET_EXPIRED",
    );
  try {
    await storePassword(id, password);
  } catch (e) {
    await returnTicket(id);
    throw e;
  }
  await dropTicket();
  await logout();
  return id;
}

/** Changes the password of a logged-in person, who has to give the current one. Only this device stays in. */
export async function changePassword(u: SessionUser, current: string, password: string) {
  if (!(await passwordIsRight(u.email, current)))
    throw badRequest("That is not your current password", {
      fields: { current: "That is not your current password" },
    });
  if (current === password)
    throw badRequest("Choose a different password", {
      fields: { password: "Choose one you are not using now" },
    });
  await storePassword(u.id, password);
  await login(u.email, password);
}
/** Checks a password without logging in. */
async function passwordIsRight(email: string, password: string): Promise<boolean> {
  if (env().mode === "local") return !!(await local.verifyPassword(email, password));
  const { data, error } = await (
    await supabaseServer({ keep: false })
  ).auth.signInWithPassword({ email, password });
  if (error || !data.session) return false;
  await endSession(data.session.access_token);
  return true;
}

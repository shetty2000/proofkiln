import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asService } from "../db";
import { env, siteUrl } from "../env";
import { AppError, badRequest, conflict, unauthorized } from "../http/errors";
import * as local from "./local";
import { supabaseServer } from "./supabase";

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

/** The signed-in, active user, or null. Role comes from the database on every request, never from the token. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  let id: string | null = null;
  if (env().mode === "supabase") {
    // Checks the token's signature here, against the project's public key, so no call to Supabase is needed.
    const { data } = await (await supabaseServer()).auth.getClaims();
    id = data?.claims.sub ?? null;
  } else {
    const token = (await cookies()).get(COOKIE)?.value;
    id = token ? await local.userIdForToken(token) : null;
  }
  if (!id) return null;
  const [u] = await asService((q) =>
    q<SessionUser>(
      "select id, email, full_name, phone, company, billing, role, status, created_at from profiles where id = $1",
      [id],
    ),
  );
  return u && u.status === "active" ? { ...u, created_at: new Date(u.created_at).toISOString() } : null;
});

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

/** Checks the details and starts a session. */
export async function login(email: string, password: string): Promise<{ role: string }> {
  const wrong = new AppError(401, "BAD_CREDENTIALS", "Email or password is incorrect");
  let id: string;
  if (env().mode === "supabase") {
    const sb = await supabaseServer();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error)
      throw error.code === "email_not_confirmed"
        ? new AppError(403, "EMAIL_NOT_CONFIRMED", "Confirm your email first. Check your inbox for the link")
        : wrong;
    id = data.user.id;
  } else {
    const found = await local.verifyPassword(email, password);
    if (!found) throw wrong;
    id = found;
  }
  const [p] = await asService((q) =>
    q<{ role: string; status: string }>("select role, status from profiles where id = $1", [id]),
  );
  if (!p || p.status !== "active") {
    if (env().mode === "supabase") await (await supabaseServer()).auth.signOut();
    throw new AppError(403, "SUSPENDED", "This account is suspended. Contact us for help");
  }
  if (env().mode === "local") await startLocalSession(id);
  return { role: p.role };
}

/** Ends the session. */
export async function logout() {
  if (env().mode === "supabase") {
    await (await supabaseServer()).auth.signOut();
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
  return r && { userId: r.userId, link: `${siteUrl()}/reset-password?token=${r.token}` };
}

/** Sets a new password from a reset link. */
export async function resetPassword(password: string, token?: string) {
  if (env().mode === "supabase") {
    const sb = await supabaseServer();
    if (!(await sb.auth.getUser()).data.user)
      throw unauthorized("This reset link has expired. Request a new one");
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw badRequest(error.message);
    return;
  }
  if (!token || !(await local.consumeResetToken(token, password)))
    throw badRequest(
      "This reset link has expired or was already used. Request a new one",
      undefined,
      "RESET_EXPIRED",
    );
}

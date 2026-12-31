import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/server/auth/supabase";
import { env, siteUrl } from "@/server/env";
import { safeNext } from "@/lib/safe-next";
/** Landing point for Supabase confirmation and password-reset links. */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const code = req.nextUrl.searchParams.get("code");
  if (env().mode === "supabase" && code) {
    const { error } = await (await supabaseServer()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(siteUrl() + next);
    // Supabase only adds a code after accepting the link. Without the cookie from the browser that asked for
    // it, the person cannot be logged in here, but a new address is confirmed all the same.
    const reset = next.startsWith("/reset-password");
    return NextResponse.redirect(`${siteUrl()}/login?${reset ? "error=browser" : "confirmed=1"}`);
  }
  return NextResponse.redirect(`${siteUrl()}/login?error=link`);
}

import { NextResponse, type NextRequest } from "next/server";
import { followLink } from "@/server/auth";
import { siteUrl } from "@/server/env";

/** Where each kind of email link ends up. */
const PAGES = {
  reset: "/new-password",
  confirmed: "/login?confirmed=1",
  "wrong-browser": "/login?error=browser",
  invalid: "/login?error=link",
};
/** Landing point for the links in confirmation and password-reset emails. It never logs anyone in. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const result = await followLink({
    code: q.get("code") ?? undefined,
    localToken: q.get("reset") ?? undefined,
    reset: (q.get("next") ?? "").startsWith("/reset-password"),
  }).catch((e) => {
    console.error("[auth] email link", e);
    return "invalid" as const;
  });
  return NextResponse.redirect(siteUrl() + PAGES[result], { headers: { "cache-control": "no-store" } });
}

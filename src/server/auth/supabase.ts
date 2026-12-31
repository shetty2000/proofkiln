import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "../env";

/**
 * Acts as the visitor: publishable key plus their session cookies. With `keep: false` nothing is written
 * back, so a session made on the way never reaches the browser.
 */
export async function supabaseServer({ keep = true } = {}) {
  const jar = await cookies();
  return createServerClient(env().NEXT_PUBLIC_SUPABASE_URL!, env().NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    // Page scripts never need the session, so they are not allowed to read it.
    cookieOptions: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        if (!keep) return;
        try {
          list.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          /* Server Components cannot set cookies; src/proxy.ts refreshes the session instead. */
        }
      },
    },
  });
}

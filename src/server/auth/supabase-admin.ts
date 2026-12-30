import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "../env";

/** Shared client, created on first use. */
let admin: ReturnType<typeof createClient> | null = null;
/** Secret-key client: private storage and user provisioning. Server only. */
export function supabaseAdmin() {
  return (admin ??= createClient(env().NEXT_PUBLIC_SUPABASE_URL!, env().SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  }));
}

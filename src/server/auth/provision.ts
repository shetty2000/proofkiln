import "server-only";
import { env } from "../env";
import * as local from "./local";
import { supabaseAdmin } from "./supabase-admin";

/** Creates a ready-to-use account. Kept free of Next.js imports so plain scripts can use it. */
export async function provisionUser(i: {
  email: string;
  password: string;
  full_name: string;
  company?: string;
}): Promise<string> {
  if (env().mode === "supabase") {
    const { data, error } = await supabaseAdmin().auth.admin.createUser({
      email: i.email,
      password: i.password,
      email_confirm: true,
      user_metadata: { full_name: i.full_name, company: i.company ?? "" },
    });
    if (error) throw new Error(error.message);
    return data.user.id;
  }
  return local.createUser(i.email, i.password, { full_name: i.full_name, company: i.company ?? "" });
}

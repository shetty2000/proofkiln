import { z } from "zod";
import { asUser } from "@/server/db";
import { route } from "@/server/http/route";
/** Optional text with a maximum length. */
const s = (n: number) => z.string().trim().max(n).default("");
/** Checks the request body. */
const body = z.object({
  full_name: z.string().trim().min(2, "Enter your name").max(120),
  company: s(120),
  phone: s(40),
  billing: z.object({
    line1: s(200),
    line2: s(200),
    city: s(100),
    region: s(100),
    postcode: s(20),
    country: s(80),
  }),
});
/** GET /api/profile: Read or update. */
export const GET = route({ access: "user" }, async ({ user }) => user);
/** PATCH /api/profile: Read or update. */
export const PATCH = route({ access: "user", body }, async ({ user, body }) => {
  await asUser(user.id, (q) =>
    q(
      "update profiles set full_name = $2, company = $3, phone = $4, billing = billing || $5::text::jsonb where id = $1",
      [user.id, body.full_name, body.company, body.phone, JSON.stringify(body.billing)],
    ),
  );
  return { ok: true };
});

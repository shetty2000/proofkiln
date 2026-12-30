import { BRAND } from "@/lib/brand";
import { z } from "zod";
import { register } from "@/server/auth";
import { route } from "@/server/http/route";
import { notify } from "@/server/services/notifications";

/** Checks the request body. */
const body = z.object({
  full_name: z.string().trim().min(2, "Enter your name").max(120),
  company: z.string().trim().max(120).default(""),
  email: z.email("Enter a valid email").max(200),
  password: z.string().min(10, "Use at least 10 characters").max(200),
});
/** POST /api/auth/register: Create a customer account. */
export const POST = route(
  { access: "public", body, limit: { max: 20, windowSec: 3600 } },
  async ({ body }) => {
    const r = await register(body);
    await notify(r.userId, {
      event: "registration",
      title: `Welcome to ${BRAND}`,
      body: "Your account is ready. Pick a product, set the size, and design it in your browser.",
      link: "/products",
      cta: "Explore products",
    });
    return { needsConfirmation: r.needsConfirmation };
  },
);

import { z } from "zod";
import { login } from "@/server/auth";
import { route } from "@/server/http/route";
/** Checks the request body. */
const body = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Enter your password").max(200),
});
/** POST /api/auth/login: Log in. */
export const POST = route({ access: "public", body, limit: { max: 30, windowSec: 900 } }, ({ body }) =>
  login(body.email, body.password),
);

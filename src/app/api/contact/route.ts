import { z } from "zod";
import { asService } from "@/server/db";
import { route } from "@/server/http/route";
import { notifyAdmins } from "@/server/services/notifications";
/** Checks the request body. */
const body = z.object({
  name: z.string().trim().min(2, "Enter your name").max(120),
  email: z.email("Enter a valid email"),
  topic: z.string().trim().max(80).default(""),
  message: z.string().trim().min(10, "Tell us a little more").max(4000),
});
/** POST /api/contact: Send a message. */
export const POST = route(
  { access: "public", body, limit: { max: 5, windowSec: 3600 } },
  async ({ body }) => {
    await asService((q) =>
      q("insert into contact_messages (name, email, topic, message) values ($1,$2,$3,$4)", [
        body.name,
        body.email,
        body.topic,
        body.message,
      ]),
    );
    await notifyAdmins({
      event: "order_status",
      title: `New enquiry from ${body.name}`,
      body: body.message.slice(0, 500),
      link: "/admin/activity",
      cta: "Read message",
    });
    return { ok: true };
  },
);

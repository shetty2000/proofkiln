import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { currentUser, type SessionUser } from "../auth";
import { asService } from "../db";
import { AppError, badRequest, forbidden, normalizeError, unauthorized } from "./errors";

/** Who may call an endpoint. */
type Access = "public" | "user" | "admin";
/** What an endpoint's handler receives. */
interface Ctx<B, P, U> {
  req: NextRequest;
  body: B;
  params: P;
  user: U;
  query: URLSearchParams;
}
/** Access, body check and rate limit of an endpoint. */
interface Opts<S extends z.ZodType | undefined> {
  access: Access;
  body?: S;
  limit?: { max: number; windowSec: number; by?: "ip" | "user" };
}

/** Successful JSON response. */
export const ok = (data: unknown, status = 200) => NextResponse.json({ data }, { status });
/** Error JSON response. */
export const fail = (e: AppError) =>
  NextResponse.json(
    { error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } },
    { status: e.status },
  );

/** Address of the caller, used for rate limits. */
const clientIp = (req: NextRequest) =>
  req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";

/** Counts calls in a time window and refuses when there are too many. */
async function rateLimit(bucket: string, max: number, windowSec: number) {
  const [r] = await asService((q) =>
    q<{ hits: number }>(
      `insert into rate_limits (bucket, hits, resets_at) values ($1, 1, now() + make_interval(secs => $2::int))
     on conflict (bucket) do update set
       hits = case when rate_limits.resets_at < now() then 1 else rate_limits.hits + 1 end,
       resets_at = case when rate_limits.resets_at < now() then excluded.resets_at else rate_limits.resets_at end
     returning hits`,
      [bucket, windowSec],
    ),
  );
  if (r.hits > max)
    throw new AppError(429, "RATE_LIMITED", "Too many attempts. Wait a few minutes and try again");
}

/** Cookie-authenticated writes must come from this site. */
function checkOrigin(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host")))
    throw forbidden("Cross-site request blocked");
  if (!origin && req.headers.get("sec-fetch-site") === "cross-site")
    throw forbidden("Cross-site request blocked");
}

/** Every API endpoint goes through here: origin check, authorisation, validation, errors. */
export function route<S extends z.ZodType | undefined = undefined, A extends Access = Access>(
  opts: Opts<S> & { access: A },
  handler: (
    c: Ctx<
      S extends z.ZodType ? z.infer<S> : undefined,
      Record<string, string>,
      A extends "public" ? SessionUser | null : SessionUser
    >,
  ) => Promise<unknown>,
) {
  return async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }): Promise<Response> => {
    try {
      checkOrigin(req);
      const user = await currentUser();
      if (opts.access !== "public" && !user) throw unauthorized();
      if (opts.access === "admin" && user!.role !== "admin") throw forbidden();
      if (opts.limit) {
        const who = opts.limit.by === "user" && user ? user.id : clientIp(req);
        await rateLimit(
          `${req.method}:${req.nextUrl.pathname.replace(/[0-9a-f-]{36}/g, ":id")}:${who}`,
          opts.limit.max,
          opts.limit.windowSec,
        );
      }
      let body: unknown;
      if (opts.body) {
        const raw = await req.json().catch(() => {
          throw badRequest("The request body is not valid JSON");
        });
        const parsed = opts.body.safeParse(raw);
        if (!parsed.success) {
          const fields: Record<string, string> = {};
          for (const i of parsed.error.issues) fields[i.path.join(".") || "_"] ??= i.message;
          throw badRequest(Object.values(fields)[0] ?? "Check the highlighted fields", { fields });
        }
        body = parsed.data;
      }
      const res = await handler({
        req,
        body: body as never,
        params: await ctx.params,
        user: user as never,
        query: req.nextUrl.searchParams,
      });
      return res instanceof Response ? res : ok(res ?? null);
    } catch (e) {
      const known = normalizeError(e);
      if (known) return fail(known);
      console.error(`[api] ${req.method} ${req.nextUrl.pathname}`, e);
      return fail(
        new AppError(500, "INTERNAL", "Something went wrong on our side. Nothing was changed. Try again"),
      );
    }
  };
}

/** Sends a file with headers that stop it running as a page. */
export function fileResponse(buf: Uint8Array, mime: string, name: string, inline = false) {
  const ascii = name.replace(/[^\w.\- ]/g, "_");
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": mime,
      "content-length": String(buf.byteLength),
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      // Customer files can contain script (SVG): never let one execute on our origin.
      "content-security-policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
    },
  });
}

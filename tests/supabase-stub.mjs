/**
 * TEST ONLY. A stand-in for the parts of Supabase's Auth and Storage HTTP APIs this app calls,
 * backed by a plain Postgres server. It checks our Supabase adapters are wired correctly;
 * it is NOT Supabase, so a real project still needs the checks in docs/SETUP_GUIDE.md.
 */
import { createServer } from "node:http";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import postgres from "postgres";
const [, , PORT = "54999", DB] = process.argv;
  const sql = postgres(DB, { max: 4, onnotice: () => {} });
const files = new Map();
  const tokens = new Map();
  const hash = (p) => "stub$" + createHash("sha256").update(p).digest("hex");
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const user = (u) => ({
  id: u.id,
  aud: "authenticated",
  role: "authenticated",
  email: u.email,
  email_confirmed_at: u.created_at,
  app_metadata: { provider: "email" },
  user_metadata: u.raw_user_meta_data,
  identities: [{ id: u.id, user_id: u.id, provider: "email" }],
  created_at: u.created_at,
  updated_at: u.created_at,
});
const session = (u) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
    const access_token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, exp, role: "authenticated", sid: randomUUID() })}.${randomBytes(16).toString("base64url")}`;
  tokens.set(access_token, u.id);
  return {
    access_token,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: exp,
    refresh_token: randomBytes(8).toString("hex"),
    user: user(u),
  };
};
const add = async (b) =>
  (
    await sql`insert into auth.users (email, encrypted_password, raw_user_meta_data) values (${b.email.toLowerCase()}, ${hash(b.password)}, ${sql.json(b.data ?? b.user_metadata ?? {})}) on conflict (email) do nothing returning *`
  )[0];
createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
    const p = decodeURIComponent(url.pathname);
    const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
    const body = () => JSON.parse(raw.toString() || "{}");
    const service = req.headers.authorization === "Bearer stub-service-key";
  const send = (s, o) => {
    res.writeHead(s, {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    });
    res.end(JSON.stringify(o));
  };
  try {
    if (req.method === "OPTIONS") return send(200, {});
    if (p === "/auth/v1/signup") {
      const u = await add(body());
      return u
        ? send(200, session(u))
        : send(422, { code: 422, error_code: "user_already_exists", msg: "User already registered" });
    }
    if (p === "/auth/v1/token") {
      const b = body();
        const [u] = await sql`select * from auth.users where email = ${String(b.email).toLowerCase()}`;
      return u && u.encrypted_password === hash(b.password)
        ? send(200, session(u))
        : send(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
    }
    if (p === "/auth/v1/user") {
      const id = tokens.get(req.headers.authorization?.slice(7));
      if (!id) return send(403, { code: 403, error_code: "session_not_found", msg: "no session" });
      const [u] = await sql`select * from auth.users where id = ${id}`;
      return send(200, user(u));
    }
    if (p === "/auth/v1/logout") {
      tokens.delete(req.headers.authorization?.slice(7));
      res.writeHead(204);
      return res.end();
    }
    if (p === "/auth/v1/recover") return send(200, {});
    if (p === "/auth/v1/admin/users" && service) {
      const u = await add(body());
      return u ? send(200, user(u)) : send(422, { code: 422, error_code: "email_exists", msg: "exists" });
    }
    const s = /^\/storage\/v1\/object\/(upload\/sign\/|sign\/)?([^/]+)\/(.+)$/.exec(p);
    if (s) {
      const [, mode, bucket, key] = s;
        const k = `${bucket}/${key}`;
        const token = url.searchParams.get("token");
      if (mode === "upload/sign/" && req.method === "POST" && service) {
        const t = randomUUID();
        tokens.set(t, k);
        return send(200, { url: `/object/upload/sign/${k}?token=${t}` });
      }
      if (mode === "upload/sign/" && req.method === "PUT") {
        if (tokens.get(token) !== k) return send(400, { error: "InvalidJWT" });
        tokens.delete(token);
        files.set(k, raw);
        return send(200, { Key: k });
      }
      if (mode === "sign/" && req.method === "POST" && service) {
        const t = randomUUID();
        tokens.set(t, k);
        return send(200, { signedURL: `/object/sign/${k}?token=${t}` });
      }
      if (mode === "sign/" && req.method === "GET") {
        if (tokens.get(token) !== k) return send(400, { error: "InvalidJWT" });
        res.writeHead(200, {
          "content-type": "application/octet-stream",
          "content-disposition": `attachment; filename="${url.searchParams.get("download") ?? key.split("/").at(-1)}"`,
        });
        return res.end(files.get(k));
      }
      if (!service) return send(403, { error: "Unauthorized", message: "row-level security" });
      if (req.method === "POST") {
        if (files.has(k)) return send(409, { error: "Duplicate" });
        files.set(k, raw);
        return send(200, { Key: k });
      }
      if (req.method === "GET") {
        if (!files.has(k)) return send(404, { error: "not_found" });
        res.writeHead(200, { "content-type": req.headers["content-type"] ?? "application/octet-stream" });
        return res.end(files.get(k));
      }
    }
    if (req.method === "DELETE" && p.startsWith("/storage/v1/object/") && service) {
      for (const f of body().prefixes ?? []) files.delete(`${p.split("/")[4]}/${f}`);
      return send(200, []);
    }
    send(404, { error: `stub has no ${req.method} ${p}` });
  } catch (e) {
    console.error(e);
    send(500, { error: String(e) });
  }
}).listen(Number(PORT), () => console.log(`supabase stub on ${PORT}`));

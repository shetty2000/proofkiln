/** Errors that are safe to show. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}
/** 400: the input is not valid. */
export const badRequest = (m: string, details?: unknown, code = "INVALID_INPUT") =>
  new AppError(400, code, m, details);
/** 401: the person is not logged in. */
export const unauthorized = (m = "Log in to continue") => new AppError(401, "UNAUTHENTICATED", m);
/** 403: the person may not do this. */
export const forbidden = (m = "You do not have access to this") => new AppError(403, "FORBIDDEN", m);
/** Also used for other people's records, so ids cannot be probed. */
export const notFound = (what = "Record") => new AppError(404, "NOT_FOUND", `${what} not found`);
/** 409: not possible in the current state. */
export const conflict = (m: string, code = "CONFLICT", details?: unknown) =>
  new AppError(409, code, m, details);
/** 422: the file or artwork cannot be used. */
export const unprocessable = (m: string, details?: unknown, code = "UNPROCESSABLE") =>
  new AppError(422, code, m, details);

/** Readable messages for rules enforced by the database. */
const DB_RULES: Record<string, [number, string]> = {
  PROOF_NOT_APPROVED: [409, "Every item needs an approved proof before production"],
  PAYMENT_REQUIRED: [409, "The order has not been paid yet"],
  INVALID_TRANSITION: [409, "Orders move one stage at a time"],
  IMMUTABLE: [409, "This record is part of the permanent history and cannot be changed"],
};
/** Maps database rule violations (see 0002_rules_and_rls.sql) to readable errors. */
export function normalizeError(e: unknown): AppError | null {
  if (e instanceof AppError) return e;
  const m = e instanceof Error ? e.message : "";
  const code = /^([A-Z_]+): /.exec(m)?.[1];
  if (code && DB_RULES[code]) return new AppError(DB_RULES[code][0], code, DB_RULES[code][1]);
  const pg = (e as { code?: string })?.code;
  if (pg === "23505") return conflict("That name or key is already in use", "DUPLICATE");
  if (pg === "23503") return conflict("This is still used by other records", "IN_USE");
  if (pg === "23514") return badRequest("A value is outside its allowed range");
  if (pg === "22P02") return notFound();
  return null;
}

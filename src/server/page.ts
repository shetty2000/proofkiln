import "server-only";
import { notFound } from "next/navigation";
import { AppError, normalizeError } from "./http/errors";
/** Lets pages call services directly: a 404 from a service becomes the not-found page. */
export async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    const n = normalizeError(e);
    if (n instanceof AppError && (n.status === 404 || n.status === 403)) notFound();
    throw e;
  }
}
/** Query parameters of a page. */
export type Search = Promise<Record<string, string | string[] | undefined>>;
/** Returns a query value only if it is a single, non-empty text. */
export const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

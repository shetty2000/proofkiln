/** Only same-site paths survive, so a login link cannot bounce someone to another site. */
export const safeNext = (n: string | null | undefined, fallback = "/account") =>
  n && /^\/(?![\\/])[^\\\r\n]*$/.test(n) ? n : fallback;

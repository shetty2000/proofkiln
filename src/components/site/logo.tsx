import { BRAND } from "@/lib/brand";
import Link from "next/link";
/** Company mark and name. */
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 text-warm" aria-label={`${BRAND} home`}>
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        <path d="M4 21V3h9.2a5.9 5.9 0 0 1 0 11.8H8.4V21z" fill="#C58A50" />
        <path d="M8.4 7.1v3.7h4.5a1.9 1.9 0 0 0 0-3.7z" fill="#101820" />
        <path d="M17 21h4v-4" fill="none" stroke="#F3F0E9" strokeWidth="1.5" />
      </svg>
      <span className="font-head text-xl font-semibold tracking-tight">{BRAND}</span>
    </Link>
  );
}

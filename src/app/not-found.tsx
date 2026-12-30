import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
/** Shown for addresses that do not exist or belong to someone else. */
export default function NotFound() {
  return (
    <main id="main" className="wrap grid min-h-[70vh] place-content-center py-20">
      <h1 className="text-4xl">Page not found</h1>
      <p className="mb-6 mt-3 max-w-md text-mute-ink">
        The link may be old, or the page belongs to another account.
      </p>
      <div className="flex gap-3">
        <Link href="/products" className={buttonStyles()}>
          Browse products
        </Link>
        <Link href="/" className={buttonStyles({ variant: "outline" })}>
          Go home
        </Link>
      </div>
    </main>
  );
}

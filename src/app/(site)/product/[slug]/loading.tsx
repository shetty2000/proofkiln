import { Skeleton } from "@/components/ui/display";
/** Outline of the product page: picture on the left, options on the right. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="wrap py-8 lg:py-12">
      <Skeleton className="h-5 w-56" />
      <div className="mt-6 grid items-start gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <div className="grid gap-5">
          <Skeleton className="aspect-4/3" />
          <Skeleton className="h-10 w-64" />
        </div>
        <div className="grid gap-6">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      </div>
    </div>
  );
}

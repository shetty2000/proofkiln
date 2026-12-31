import { PageSkeleton } from "@/components/ui/display";
/** Shown at once while this page loads, under the header. */
export default function Loading() {
  return (
    <div className="wrap py-12">
      <PageSkeleton />
    </div>
  );
}

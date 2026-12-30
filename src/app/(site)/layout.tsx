import { SiteFooter, SiteHeader } from "@/components/site/chrome";
/** Header and footer around every public and customer page. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="min-h-[60vh]">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

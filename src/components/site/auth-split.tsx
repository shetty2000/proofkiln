import Image from "next/image";

/** Two-column frame for log in, register and password pages: form on one side, product picture on the other. */
export function AuthSplit({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_1.1fr]">
      <div className="grid place-items-center px-5 py-16 sm:px-8">{children}</div>
      <div className="relative hidden bg-ink lg:block">
        <Image
          src="/images/d_race.webp"
          alt=""
          fill
          priority
          sizes="(min-width:1024px) 55vw, 1px"
          className="object-cover"
        />
      </div>
    </div>
  );
}

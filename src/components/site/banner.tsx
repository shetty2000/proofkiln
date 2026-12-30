import Image from "next/image";

/** Full-width page opening: large title and introduction, with an optional picture that runs to the screen edge. */
export function Banner({
  title,
  intro,
  image,
  alt = "",
  above,
  children,
}: {
  title: string;
  intro?: string;
  image?: string;
  alt?: string;
  /** shown over the title, such as breadcrumbs */
  above?: React.ReactNode;
  /** shown under the introduction, such as buttons */
  children?: React.ReactNode;
}) {
  return (
    <section className="relative bg-ink text-warm">
      <div className="wrap">
        <div
          className={
            image
              ? "py-10 lg:flex lg:min-h-[23rem] lg:w-[46%] lg:flex-col lg:justify-center"
              : "py-10 lg:py-14"
          }
        >
          {above && <div className="mb-6">{above}</div>}
          <h1 className="text-[clamp(2.1rem,3.4vw,3.75rem)] font-medium leading-none tracking-[-0.03em]">
            {title}
          </h1>
          {intro && <p className="mt-4 max-w-2xl text-warm/80 sm:text-lg">{intro}</p>}
          {children}
        </div>
      </div>
      {image && (
        <div className="relative aspect-16/10 lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-1/2">
          <Image
            src={image}
            alt={alt}
            fill
            priority
            sizes="(min-width:1024px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      )}
    </section>
  );
}

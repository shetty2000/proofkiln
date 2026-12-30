import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

/** Button styles by variant and size, also used for links. */
export const buttonStyles = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-sm font-medium transition-[background-color,border-color,color,transform] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[1.1em] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-copper text-ink hover:bg-copper-lift",
        dark: "bg-ink text-warm hover:bg-ink-3",
        outline: "border border-ink/25 bg-transparent text-ink hover:border-ink",
        inverse: "border border-warm/35 bg-transparent text-warm hover:border-warm",
        ghost: "text-ink hover:bg-ink/6",
        danger: "bg-bad text-white hover:bg-bad/90",
      },
      size: { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5", lg: "h-13 px-7 text-lg", icon: "size-10" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);
/** Button settings; `busy` shows a spinner and blocks clicks. */
type Props = React.ComponentProps<"button"> &
  VariantProps<typeof buttonStyles> & { asChild?: boolean; busy?: boolean };
/** Standard button. */
export function Button({
  className,
  variant,
  size,
  asChild,
  busy,
  children,
  disabled,
  type = "button",
  ...p
}: Props) {
  const c = cn(buttonStyles({ variant, size }), className);
  if (asChild)
    return (
      <Slot.Root className={c} {...p}>
        {children}
      </Slot.Root>
    );
  return (
    <button type={type} className={c} disabled={disabled || busy} aria-busy={busy || undefined} {...p}>
      {busy && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

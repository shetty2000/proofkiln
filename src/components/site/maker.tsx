"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { buttonStyles } from "../ui/button";

/** One piece that the homepage makes in front of the visitor. */
export interface MakerItem {
  slug: string;
  name: string;
  /** picture with a transparent background */
  image: string;
  /** what the workshop is doing, such as "Printing" */
  verb: string;
  /** which way the work moves across the piece */
  from: "top" | "bottom" | "left";
  /** background colour behind this piece */
  ground: string;
  /** ready-made price line, such as "5 from £24.00" */
  price: string;
}

/** How long one piece takes to appear, in milliseconds. */
const MAKE_MS = 4200;
/** How long a finished piece stays before the next one starts. */
const REST_MS = 2200;

/** Part of the piece that is already made, as a CSS clip. */
const madePart = (from: MakerItem["from"], p: number) => {
  const left = `${100 - p * 100}%`;
  return from === "top"
    ? `inset(0 0 ${left} 0)`
    : from === "bottom"
      ? `inset(${left} 0 0 0)`
      : `inset(0 ${left} 0 0)`;
};

/** Homepage opening: headline beside a stage where one product after another is made. */
export function Maker({ items, children }: { items: MakerItem[]; children: React.ReactNode }) {
  /** the piece being made */
  const [active, setActive] = useState(0);
  /** share of the piece that is finished, from 0 to 1 */
  const [done, setDone] = useState(0);
  /** false after the visitor presses pause */
  const [playing, setPlaying] = useState(true);
  /** the section, watched so the animation rests while it is off screen */
  const section = useRef<HTMLElement>(null);
  /** time already spent on the current piece */
  const spent = useRef(0);

  useEffect(() => {
    // People who ask for less motion get finished pieces and change them by hand.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = requestAnimationFrame(() => {
        setDone(1);
        setPlaying(false);
      });
      return () => cancelAnimationFrame(id);
    }
    if (!playing) return;
    let visible = true;
    let last = performance.now();
    let frame = 0;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (section.current) io.observe(section.current);
    /** Moves the work on by the time since the previous frame. */
    const step = (now: number) => {
      // A hidden tab reports one very long frame, which is cut short here.
      if (visible) spent.current += Math.min(now - last, 100);
      last = now;
      if (spent.current >= MAKE_MS + REST_MS) {
        spent.current = 0;
        setActive((a) => (a + 1) % items.length);
      }
      setDone(Math.min(1, spent.current / MAKE_MS));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
    };
  }, [playing, items.length]);

  /** Shows another piece. While paused it appears finished. */
  const go = (n: number) => {
    spent.current = 0;
    setActive((n + items.length) % items.length);
    setDone(playing ? 0 : 1);
  };

  const item = items[active];
  const percent = Math.round(done * 100);
  const vertical = item.from !== "left";
  const control =
    "grid size-11 place-items-center rounded-sm border border-warm/30 transition-colors hover:border-warm hover:bg-white/8";
  return (
    <section
      ref={section}
      data-nav="/"
      className="overflow-hidden text-warm transition-[background-color] duration-1000"
      style={{ backgroundColor: item.ground }}
    >
      <div className="wrap grid items-center gap-x-10 gap-y-6 pb-10 pt-10 xl:min-h-[min(calc(100svh-4rem),52rem)] xl:grid-cols-[1fr_1.15fr] xl:py-8">
        <div>{children}</div>
        <div>
          <div className="relative mx-auto aspect-square w-full max-w-[min(38rem,62svh)] max-xl:max-w-[26rem]">
            {items.map((i, n) => {
              // Only the current piece and the next one are loaded, so the page opens quickly.
              if (n !== active && n !== (active + 1) % items.length) return null;
              const on = n === active;
              return (
                <div key={i.slug} className={cn("absolute inset-0", !on && "invisible")}>
                  {/* the whole piece as a faint plan */}
                  <Image
                    src={i.image}
                    alt=""
                    fill
                    priority={n === 0}
                    sizes="(min-width:1280px) 38rem, 26rem"
                    className="object-contain opacity-[0.13] grayscale"
                  />
                  {/* the part that is made so far */}
                  <div className="absolute inset-0" style={{ clipPath: madePart(i.from, on ? done : 0) }}>
                    <Image
                      src={i.image}
                      alt={on ? i.name : ""}
                      fill
                      priority={n === 0}
                      sizes="(min-width:1280px) 38rem, 26rem"
                      className="object-contain"
                    />
                  </div>
                </div>
              );
            })}
            {/* the tool passing over the piece */}
            <div
              aria-hidden
              className={cn(
                "absolute bg-copper transition-opacity duration-300",
                vertical ? "inset-x-[4%] h-0.5" : "inset-y-[4%] w-0.5",
                done > 0 && done < 1 ? "opacity-100" : "opacity-0",
              )}
              style={
                vertical
                  ? { top: `${(item.from === "top" ? done : 1 - done) * 100}%` }
                  : { left: `${done * 100}%` }
              }
            >
              <span
                className={cn(
                  "absolute rounded-sm bg-copper",
                  vertical ? "-top-1.5 right-0 h-3.5 w-9" : "-left-1.5 top-0 h-9 w-3.5",
                )}
              />
            </div>
          </div>
          <div className="mx-auto mt-4 max-w-[38rem] max-xl:max-w-[26rem]">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="num text-[0.9375rem] text-warm/75">
                  {done < 1 ? item.verb : "Finished"} <span aria-hidden>{percent}%</span>
                </p>
                <p className="font-head text-2xl font-medium sm:text-3xl">{item.name}</p>
              </div>
              <div role="group" aria-label="Pieces being made" className="flex gap-1.5">
                <button
                  type="button"
                  aria-label="Previous piece"
                  className={control}
                  onClick={() => go(active - 1)}
                >
                  <ChevronLeft size={19} />
                </button>
                <button
                  type="button"
                  aria-label={playing ? "Pause the animation" : "Play the animation"}
                  className={control}
                  onClick={() => setPlaying(!playing)}
                >
                  {playing ? <Pause size={17} /> : <Play size={17} />}
                </button>
                <button
                  type="button"
                  aria-label="Next piece"
                  className={control}
                  onClick={() => go(active + 1)}
                >
                  <ChevronRight size={19} />
                </button>
              </div>
            </div>
            <div aria-hidden className="mt-4 h-0.5 bg-warm/20">
              <div className="h-full origin-left bg-copper" style={{ transform: `scaleX(${done})` }} />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="num text-warm/75">{item.price}</p>
              <Link
                href={`/product/${item.slug}`}
                className={buttonStyles({ variant: "inverse", size: "sm" })}
              >
                Make this one
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

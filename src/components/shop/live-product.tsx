"use client";

import { useEffect, useId, useState } from "react";
import { docFromTemplate, outlinePath } from "@/lib/artwork/geometry";
import { docToSvg } from "@/lib/artwork/svg";
import type { ArtworkDoc, Template } from "@/lib/artwork/types";
import { outlineFor } from "@/lib/config-rules";
import type { Product, ProductConfig } from "@/lib/types";
import { cn } from "@/lib/utils";
import { getFont, loadFont } from "../studio/fonts";

/** How a material looks: how artwork sits on it, how thick it is, and its surface texture. */
interface Surface {
  /** print = ink on a sheet, clear = see-through, solid = the material is the background */
  kind: "print" | "clear" | "solid";
  /** visible edge in drawing units */
  edge?: number;
  edgeColor?: string;
  texture?: "fibre" | "wood" | "metal" | "flute";
  /** shine over the surface, 0 to 1 */
  shine?: number;
  /** water drops, used to show a waterproof material */
  drops?: boolean;
}
/** Looks by material code. Materials added in the console use plain ink on their own swatch colour. */
const SURFACES: Record<string, Surface> = {
  "gloss-paper": { kind: "print", shine: 0.32 },
  "white-vinyl": { kind: "print", drops: true },
  kraft: { kind: "print", texture: "fibre" },
  "clear-film": { kind: "clear", shine: 0.2 },
  "synthetic-paper": { kind: "print" },
  "recycled-card": { kind: "print", texture: "fibre", edge: 3, edgeColor: "#b7a786" },
  "pvc-card": { kind: "print", shine: 0.25, edge: 5, edgeColor: "#c9cecd" },
  "fluted-2mm": { kind: "print", texture: "flute", edge: 6, edgeColor: "#c3cac6" },
  "fluted-4mm": { kind: "print", texture: "flute", edge: 13, edgeColor: "#b5beb9" },
  brass: { kind: "solid", texture: "metal", edge: 4, edgeColor: "#8d6c36", shine: 0.35 },
  aluminium: { kind: "solid", texture: "metal", edge: 4, edgeColor: "#8e9497", shine: 0.35 },
  "clear-acrylic": { kind: "clear", edge: 11, edgeColor: "#8fb3aa", shine: 0.28 },
  "birch-ply": { kind: "solid", texture: "wood", edge: 10, edgeColor: "#7a5630" },
  "walnut-ply": { kind: "solid", texture: "wood", edge: 10, edgeColor: "#3a2113" },
};
/** Noise settings of each texture: horizontal and vertical grain, and strength. */
const GRAIN = {
  fibre: ["0.55 0.75", 0.17],
  wood: ["0.005 0.13", 0.27],
  metal: ["0.004 0.55", 0.28],
  flute: ["0.2 0.2", 0],
} as const;
/** Stamp ink colours by option value. */
const INKS: Record<string, string> = { black: "#101820", green: "#244a40", red: "#9c2b20" };
/** Drawing size; the piece is centred inside it. */
const W = 800;
/** Drawing height. */
const H = 600;
/** Where the water drops sit, as fractions of the piece, with their size. */
const DROPS = [
  [0.14, 0.2, 7],
  [0.2, 0.31, 4],
  [0.83, 0.17, 9],
  [0.77, 0.27, 4.5],
  [0.88, 0.7, 6],
  [0.24, 0.78, 8],
  [0.31, 0.7, 3.5],
  [0.62, 0.86, 5],
];

/** Returns the artwork with every mark in one ink, as a stamp would leave it. */
const inOneInk = (doc: ArtworkDoc, ink: string): ArtworkDoc => ({
  ...doc,
  elements: doc.elements.map((e) =>
    e.type === "text"
      ? { ...e, color: ink }
      : e.type === "shape"
        ? { ...e, fill: e.fill && ink, stroke: e.stroke && ink }
        : e,
  ),
});

/** Turns a document into an image address, or null while a font is still downloading. */
function drawArt(doc: ArtworkDoc, solid: boolean): string | null {
  if (doc.elements.some((e) => e.type === "text" && !getFont(e.fontId))) return null;
  const svg = docToSvg(solid ? { ...doc, background: "none" } : doc, {
    bleed: 0,
    outline: "rect",
    trimmed: true,
    fonts: getFont,
    image: () => null,
    widthPx: 1200,
  });
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Live drawing of the piece being configured. Size, orientation, shape, material and visible options
 * all change it. Artwork comes from the customer's design, or from the product's first template.
 */
export function LiveProduct({
  product: p,
  config: c,
  template,
  design,
  compact,
  className,
}: {
  product: Product;
  config: ProductConfig;
  template: Template | null;
  design?: { versionId: string; name: string } | null;
  /** small version without measurements, for the price bar on phones */
  compact?: boolean;
  className?: string;
}) {
  /** Unique prefix, because the drawing can be on the page twice. */
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  /** Becomes true once the template's fonts are ready. */
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all((template?.placeholders ?? []).map((x) => loadFont(x.font_id)))
      .then(() => live && setReady(true))
      .catch(() => {}); // without fonts the plain material is still shown
    return () => {
      live = false;
    };
  }, [template]);

  const material = p.materials.find((m) => m.id === c.materialId) ?? p.materials[0];
  const swatch = material?.swatch ?? "#ffffff";
  const ink = c.options.ink ? (INKS[c.options.ink] ?? INKS.black) : null;
  // A stamp is shown by the mark it leaves on paper; its material appears on the small die beside it.
  const look: Surface = ink ? { kind: "print" } : (SURFACES[material?.slug ?? ""] ?? { kind: "print" });
  // Where a product comes in wood or metal, the template's background stands for the material itself.
  const solid = p.materials.some((m) => SURFACES[m.slug]?.kind === "solid");
  const outline = outlineFor(p, c);

  // True proportions. Larger pieces are drawn larger, but small ones stay big enough to see.
  const relative = Math.sqrt((c.width * c.height) / (p.default_width_mm * p.default_height_mm));
  const fill = compact ? 1.28 : Math.min(1, Math.max(0.5, 0.86 * relative ** 0.45));
  const scale = Math.min(560 / c.width, 390 / c.height) * fill;
  const w = c.width * scale;
  const h = c.height * scale;
  const path = outlinePath(outline, w, h);
  /** Size and shape of the small stamp die drawn beside the mark. */
  const dieScale = Math.min(150 / w, 100 / h);
  const dieW = w * dieScale;
  const dieH = h * dieScale;
  const die = outlinePath(outline, dieW, dieH);

  let art: string | null = null;
  if (design) art = `/api/designs/versions/${design.versionId}/preview`;
  else if (template && ready) {
    const doc = docFromTemplate(template, c.width, c.height, { inset: p.safe_mm, outline });
    art = drawArt(ink ? inOneInk(doc, ink) : doc, solid);
  }

  /** The value of an option, or an empty string when the product does not have it. */
  const opt = (key: string) => c.options[key] ?? "";
  const shine = opt("finish") === "gloss" ? 0.6 : opt("finish") === "matt" ? 0 : (look.shine ?? 0);
  const edge = look.edge ?? 0;
  const tag = opt("tear_tag") === "yes" ? h * 0.17 : 0;
  const corner = Math.min(w, h) * 0.07;
  /** Hole centres, for whichever hole option the product has. */
  const holes: [number, number][] =
    opt("holes") === "four"
      ? [
          [corner, corner],
          [w - corner, corner],
          [corner, h - corner],
          [w - corner, h - corner],
        ]
      : opt("fixing") === "two"
        ? [
            [corner * 1.2, h / 2],
            [w - corner * 1.2, h / 2],
          ]
        : opt("hole") === "yes"
          ? [[w * 0.1125, h / 2]]
          : [];
  const hole = opt("hole") === "yes" ? w * 0.026 : Math.min(9, corner * 0.42);
  const lanyard = { black: "#101820", green: "#244a40" }[opt("lanyard")];
  const roll = p.options.some((o) => o.key === "core");
  const x = (W - w) / 2 - (ink ? 70 : 0);
  const y = (H - h - tag) / 2 + (lanyard ? 34 : 0) - (opt("base") === "walnut" ? 24 : 0);
  /** One line of plain words, also read out by screen readers. */
  const summary = `${c.width} × ${c.height} mm, ${material?.name ?? ""}`;

  /** The sheet itself: material, artwork and surface effects, cut to shape. */
  const sheet = (
    <g clipPath={`url(#${id}cut)`}>
      <rect width={w} height={h} fill={ink ? "#ffffff" : swatch} opacity={look.kind === "clear" ? 0.45 : 1} />
      {look.kind === "solid" && <rect width={w} height={h} filter={`url(#${id}grain)`} />}
      {art && (
        <image
          href={art}
          width={w}
          height={h}
          preserveAspectRatio="none"
          opacity={look.kind === "clear" ? 0.84 : 1}
          style={{ mixBlendMode: look.kind === "print" ? "multiply" : "normal" }}
        />
      )}
      {look.texture === "fibre" && <rect width={w} height={h} filter={`url(#${id}grain)`} />}
      {look.texture === "flute" && <rect width={w} height={h} fill={`url(#${id}flute)`} />}
      {opt("finish") === "matt" && <rect width={w} height={h} fill="#ffffff" opacity={0.13} />}
      {shine > 0 && <rect width={w} height={h} fill={`url(#${id}shine)`} opacity={shine} />}
      {look.drops &&
        DROPS.map(([a, b, r]) => (
          <g key={`${a}`} transform={`translate(${a * w} ${b * h}) scale(1.6)`}>
            <ellipse rx={r} ry={r * 0.9} fill="#ffffff" opacity={0.42} />
            <ellipse rx={r} ry={r * 0.9} fill="none" stroke="#101820" strokeOpacity={0.3} />
            <circle cx={-r * 0.3} cy={-r * 0.35} r={r * 0.24} fill="#ffffff" />
          </g>
        ))}
    </g>
  );

  return (
    <svg
      viewBox={compact ? `${x - 24} ${y - 24} ${w + 48} ${h + tag + 48}` : `0 0 ${W} ${H}`}
      role="img"
      aria-label={design ? `Your artwork: ${design.name}, ${summary}` : `Live preview: ${summary}`}
      className={cn("block w-full", className)}
    >
      <defs>
        <clipPath id={`${id}cut`}>
          <path d={path} />
        </clipPath>
        <linearGradient id={`${id}stage`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d6cfc6" />
          <stop offset="0.7" stopColor="#dfdad2" />
          <stop offset="1" stopColor="#e6e2da" />
        </linearGradient>
        <linearGradient id={`${id}shine`} x1="0" y1="0" x2="1" y2="0.8">
          <stop offset="0.12" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="0.48" stopColor="#fff" stopOpacity="0.5" />
          <stop offset="0.56" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <pattern id={`${id}flute`} width="7" height="7" patternUnits="userSpaceOnUse">
          <path d="M0.5 0V7" stroke="#101820" strokeOpacity="0.09" />
        </pattern>
        <pattern
          id={`${id}behind`}
          width="26"
          height="26"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="13" height="26" fill="#101820" opacity="0.09" />
        </pattern>
        {look.texture && (
          <filter id={`${id}grain`} x="0" y="0" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency={GRAIN[look.texture][0]}
              numOctaves="4"
              seed="7"
            />
            <feColorMatrix
              values={`0 0 0 0 0.12  0 0 0 0 0.07  0 0 0 0 0.03  ${GRAIN[look.texture][1] * 3.2} 0 0 0 ${-GRAIN[look.texture][1] * 1.25}`}
            />
          </filter>
        )}
        <filter id={`${id}shadow`} x="-20%" y="-20%" width="140%" height="160%">
          <feGaussianBlur stdDeviation="13" />
        </filter>
      </defs>
      {!compact && <rect width={W} height={H} fill={`url(#${id}stage)`} />}
      {/* Stripes behind see-through materials, so the transparency can be seen */}
      {look.kind === "clear" && !compact && (
        <rect x={x - 24} y={y - 24} width={w + 48} height={h + 48} fill={`url(#${id}behind)`} />
      )}
      {lanyard && (
        <g fill="none" stroke={lanyard} strokeWidth="15">
          <path d={`M${W / 2 - 92} -10L${W / 2} ${y - 26}L${W / 2 + 92} -10`} strokeLinejoin="round" />
          <path d={`M${W / 2} ${y - 30}V${y + 12}`} stroke="#9aa0a4" strokeWidth="9" />
        </g>
      )}
      {roll && !compact && (
        <g>
          <rect y={y - 14} width={W} height={h + 28} fill="#f6f3ec" />
          {[-1, 1].map((side) => (
            <g key={side} transform={`translate(${x + side * (w + 20)} ${y})`} opacity="0.5">
              {sheet}
            </g>
          ))}
        </g>
      )}
      <g transform={`translate(${x} ${y})`}>
        <path
          d={path}
          transform={`translate(0 ${16 + edge})`}
          fill="#3b3024"
          opacity={roll ? 0 : look.kind === "clear" ? 0.18 : 0.34}
          filter={`url(#${id}shadow)`}
        />
        {opt("base") === "walnut" && (
          <g>
            <rect x={-w * 0.09} y={h - 6} width={w * 1.18} height={48} rx="3" fill="#6d4327" />
            <rect x={-w * 0.09} y={h - 6} width={w * 1.18} height={7} rx="3" fill="#8a5a38" />
          </g>
        )}
        {edge > 0 && <path d={path} transform={`translate(${edge * 0.45} ${edge})`} fill={look.edgeColor} />}
        {tag > 0 && (
          <g>
            <rect y={h} width={w} height={tag} fill={swatch} />
            <path
              d={`M0 ${h}H${w}`}
              stroke="#101820"
              strokeOpacity="0.55"
              strokeWidth="2"
              strokeDasharray="7 6"
            />
            <rect
              x={w * 0.36}
              y={h + tag * 0.36}
              width={w * 0.28}
              height={tag * 0.28}
              fill="#101820"
              opacity="0.16"
            />
          </g>
        )}
        <g style={{ isolation: "isolate" }}>{sheet}</g>
        <path d={path} fill="none" stroke="#101820" strokeOpacity={look.kind === "clear" ? 0.4 : 0.14} />
        {holes.map(([a, b]) => (
          <circle
            key={`${a}-${b}`}
            cx={a}
            cy={b}
            r={hole}
            fill="#d9d3ca"
            stroke="#101820"
            strokeOpacity="0.45"
          />
        ))}
        {opt("fixing") === "standoff" &&
          [corner * 1.2, w - corner * 1.2].flatMap((a) =>
            [corner * 1.2, h - corner * 1.2].map((b) => (
              <g key={`${a}-${b}`}>
                <circle cx={a} cy={b} r={hole * 1.7} fill="#aeb4b7" stroke="#6c7276" />
                <circle cx={a - 2} cy={b - 2} r={hole * 0.8} fill="#e8ecee" />
              </g>
            )),
          )}
        {opt("ties") === "three" &&
          [0.24, 0.5, 0.76].map((a) => (
            <g key={a}>
              <rect x={a * w - 4} y={-20} width="8" height="32" rx="4" fill="#0b0d0f" />
              <rect x={a * w - 7} y={4} width="14" height="10" rx="2" fill="#23292e" />
            </g>
          ))}
      </g>
      {ink && !compact && material && (
        <g transform={`translate(${W - 115 - dieW / 2} ${H - 84 - dieH / 2})`}>
          <path d={die} transform="translate(0 7)" fill="#6d4327" />
          <path d={die} fill={swatch} />
          {/* The die is a mirror image of the mark it makes */}
          {art && (
            <g
              transform={`translate(${dieW} 0) scale(-1 1)`}
              opacity="0.55"
              style={{ mixBlendMode: "multiply" }}
            >
              <image href={art} width={dieW} height={dieH} />
            </g>
          )}
        </g>
      )}
      {!compact && (
        <g
          aria-hidden
          fill="none"
          stroke="#56606a"
          className="font-body text-[27px] font-medium sm:text-[17px] [&_text]:fill-ink [&_text]:stroke-none"
        >
          <path
            d={`M${x} ${y + h + tag + 40 + (opt("base") === "walnut" ? 40 : 0)}h${w}m0 -7v14M${x} ${y + h + tag + 33 + (opt("base") === "walnut" ? 40 : 0)}v14`}
          />
          <text x={x + w / 2} y={y + h + tag + 70 + (opt("base") === "walnut" ? 40 : 0)} textAnchor="middle">
            {c.width} mm
          </text>
          <path d={`M${x - 34} ${y}v${h}m-7 0h14M${x - 41} ${y}h14`} />
          <text transform={`translate(${x - 48} ${y + h / 2}) rotate(-90)`} textAnchor="middle">
            {c.height} mm
          </text>
        </g>
      )}
    </svg>
  );
}

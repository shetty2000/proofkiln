/** Print-area geometry and the rules that keep artwork inside it. Shared by editor and server. */
import type { ArtElement, ArtworkDoc, Template, TextElement } from "./types";
import type { Outline } from "../types";

/** The space artwork must stay inside. */
export interface Area {
  width: number;
  height: number;
  inset: number;
  outline: Outline;
}
/** Position, size and rotation of an element. */
type Box = Pick<ArtElement, "x" | "y" | "w" | "h" | "rotation">;
/** Tolerance in mm for rounding: half a hairline. */
const EPS = 0.05; // mm; half a hairline of float and rounding slack

/** The four corners of a rotated box. */
export function corners(b: Box): [number, number][] {
  const a = (b.rotation * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const dx = (i * b.w) / 2;
    const dy = (j * b.h) / 2;
    return [b.x + dx * c - dy * s, b.y + dx * s + dy * c];
  });
}
/** The upright rectangle around a rotated box. */
export function bounds(b: Box) {
  const p = corners(b);
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}

/** Handlebar-plate contour, as fractions of width and height. */
const PLATE: [number, number][] = [
  [0.06, 0],
  [0.94, 0],
  [1, 0.1],
  [1, 0.6],
  [0.9, 0.9],
  [0.8, 1],
  [0.2, 1],
  [0.1, 0.9],
  [0, 0.6],
  [0, 0.1],
];
/** Radius used by the rounded cut shape. */
const cornerRadius = (w: number, h: number) => Math.min(w, h) * 0.08;

/** The cut contour at an offset (positive = outward into the bleed, negative = inset). */
export function outlinePath(o: Outline, w: number, h: number, offset = 0): string {
  const x = -offset;
  const y = -offset;
  const W = w + 2 * offset;
  const H = h + 2 * offset;
  if (o === "ellipse") {
    const rx = W / 2;
    const ry = H / 2;
    const cx = w / 2;
    const cy = h / 2;
    return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 1 ${cx + rx} ${cy}A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}Z`;
  }
  if (o === "plate")
    return PLATE.map(([a, b], i) => `${i ? "L" : "M"}${x + a * W} ${y + b * H}`).join("") + "Z";
  if (o === "rounded") {
    const r = Math.max(0, cornerRadius(w, h) + offset);
    return `M${x + r} ${y}H${x + W - r}A${r} ${r} 0 0 1 ${x + W} ${y + r}V${y + H - r}A${r} ${r} 0 0 1 ${x + W - r} ${y + H}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + H - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  }
  return `M${x} ${y}H${x + W}V${y + H}H${x}Z`;
}

/** Whether a point is inside the print area, following the cut shape. */
export function pointInArea([px, py]: [number, number], a: Area): boolean {
  const { width: w, height: h, inset: i } = a;
  if (px < i - EPS || py < i - EPS || px > w - i + EPS || py > h - i + EPS) return false;
  if (a.outline === "ellipse") {
    const rx = w / 2 - i + EPS;
    const ry = h / 2 - i + EPS;
    return ((px - w / 2) / rx) ** 2 + ((py - h / 2) / ry) ** 2 <= 1;
  }
  if (a.outline === "plate") {
    // convex polygon: distance inside every edge must be at least the inset
    const pts = PLATE.map(([x, y]) => [x * w, y * h]);
    return pts.every(([x1, y1], k) => {
      const [x2, y2] = pts[(k + 1) % pts.length];
      const L = Math.hypot(x2 - x1, y2 - y1);
      return ((x2 - x1) * (py - y1) - (y2 - y1) * (px - x1)) / L >= i - EPS;
    });
  }
  if (a.outline === "rounded") {
    const r = Math.max(0, cornerRadius(w, h) - i);
    const cx = Math.min(Math.max(px, i + r), w - i - r);
    const cy = Math.min(Math.max(py, i + r), h - i - r);
    return Math.hypot(px - cx, py - cy) <= r + EPS || cx === px || cy === py;
  }
  return true;
}
/** Whether a whole box is inside the print area. */
export const isInside = (b: Box, a: Area) => corners(b).every((p) => pointInArea(p, a));

/** Nudges a box back into the area. Null when it cannot fit at this size. */
export function clampInto<T extends Box>(b: T, a: Area): T | null {
  if (isInside(b, a)) return b;
  const n = { ...b };
  const q = bounds(n);
  const i = a.inset;
  if (q.x2 - q.x1 > a.width - 2 * i + EPS || q.y2 - q.y1 > a.height - 2 * i + EPS) return null;
  n.x += Math.max(0, i - q.x1) - Math.max(0, q.x2 - (a.width - i));
  n.y += Math.max(0, i - q.y1) - Math.max(0, q.y2 - (a.height - i));
  if (isInside(n, a)) return n;
  // Shaped outlines: walk towards the centre until every corner is inside.
  for (let t = 0.02; t <= 1.0001; t += 0.02) {
    const m = { ...n, x: n.x + (a.width / 2 - n.x) * t, y: n.y + (a.height / 2 - n.y) * t };
    if (isInside(m, a)) return m;
  }
  return null;
}

/**
 * Shrinks a box, without turning it, until it fits the cut shape. The box stays where it is if it can;
 * it is pulled towards the centre only when it would otherwise become too small to use.
 */
export function fitBox<T extends Box>(b: T, a: Area): T {
  if (isInside(b, a)) return b;
  let best = { score: 0, box: b };
  for (let pull = 0; pull <= 1.001 && best.score < 0.55; pull += 0.1) {
    const at = { ...b, x: b.x + (a.width / 2 - b.x) * pull, y: b.y + (a.height / 2 - b.y) * pull };
    for (let k = 1; k >= 0.1; k -= 0.02) {
      const h = b.h * k;
      if (k <= best.score) break;
      // The widest box of this height that fits, found by halving.
      let lo = 0;
      let hi = b.w;
      for (let i = 0; i < 18; i++) {
        const mid = (lo + hi) / 2;
        if (isInside({ ...at, w: mid, h }, a)) lo = mid;
        else hi = mid;
      }
      const score = Math.min(k, lo / b.w);
      if (score > best.score)
        best = { score, box: { ...at, x: r3(at.x), y: r3(at.y), w: Math.floor(lo * 100) / 100, h: r3(h) } };
    }
  }
  return best.box;
}

/** Shrinks an element evenly, about its centre, until it fits. Text keeps its size in step with its box. */
function shrinkInto(e: ArtElement, a: Area): ArtElement | null {
  for (let k = 0.98; k > 0.02; k *= 0.96) {
    const small = { ...e, w: r3(e.w * k), h: r3(e.h * k) };
    const n = clampInto(small, a);
    if (n) return n.type === "text" ? { ...n, sizePt: r3(n.sizePt * k) } : n;
  }
  return null;
}

/** Brings an element inside the print area: moves it if that is enough, otherwise makes it smaller. */
export function bringInside(e: ArtElement, a: Area): ArtElement {
  const moved = clampInto(e, a);
  if (moved) return moved;
  if (e.type === "text" && e.placeholder && !(e.rotation % 180)) {
    const n = fitBox(e, a);
    if (isInside(n, a)) return allowSmaller(n, n.w / e.w, n.h / e.h);
  }
  return shrinkInto(e, a) ?? e;
}

/** Lowers the smallest permitted size of fitted text when its box had to become smaller. */
function allowSmaller(e: TextElement, kw: number, kh: number): TextElement {
  const k = Math.min(1, kw, kh);
  return e.fit && k < 1 ? { ...e, fit: { ...e.fit, minPt: Math.max(1, r3(e.fit.minPt * k)) } } : e;
}

/** Brings everything the customer can edit inside the print area. Returns the same document if nothing moved. */
export function fitDoc(doc: ArtworkDoc, area: Pick<Area, "inset" | "outline">): ArtworkDoc {
  const a: Area = { ...area, width: doc.width, height: doc.height };
  let changed = false;
  const elements = doc.elements.map((e) => {
    if (e.decor || isInside(e, a)) return e;
    changed = true;
    // Template boxes are shrunk in place first, so two lines of text are never pushed together.
    if (e.type === "text" && e.placeholder && !(e.rotation % 180)) {
      const n = fitBox(e, a);
      if (isInside(n, a)) return allowSmaller(n, n.w / e.w, n.h / e.h);
    }
    return bringInside(e, a);
  });
  return changed ? { ...doc, elements } : doc;
}

/** Rounds to a thousandth of a millimetre. */
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Turns a template into a document at the configured size. Given the cut shape, text boxes that would
 * cross it, such as the corners of a wide line on a round label, are made to fit.
 */
export function docFromTemplate(
  t: Template,
  width: number,
  height: number,
  area?: Pick<Area, "inset" | "outline">,
): ArtworkDoc {
  const sx = width / t.width_mm;
  const sy = height / t.height_mm;
  const s = Math.min(sx, sy);
  const doc: ArtworkDoc = {
    version: 1,
    width,
    height,
    background: t.background,
    templateId: t.id,
    elements: [
      ...t.artwork.map((e): ArtElement => {
        const g = { x: r3(e.x * sx), y: r3(e.y * sy), w: r3(e.w * sx), h: r3(e.h * sy), decor: true };
        if (e.type === "text")
          return { ...e, ...g, w: r3(e.w * s), h: r3(e.h * s), sizePt: r3(e.sizePt * s) };
        if (e.type === "shape")
          return { ...e, ...g, strokeWidth: r3(e.strokeWidth * s), radius: r3(e.radius * s) };
        return { ...e, ...g };
      }),
      ...t.placeholders.map((p): ArtElement => ({
        id: `ph-${p.key}`,
        type: "text",
        placeholder: p.key,
        label: p.label,
        required: p.required,
        text: p.default_value,
        x: r3((p.x_mm + p.width_mm / 2) * sx),
        y: r3((p.y_mm + p.height_mm / 2) * sy),
        w: r3(p.width_mm * sx),
        h: r3(p.height_mm * sy),
        rotation: 0,
        fontId: p.font_id as never,
        sizePt: r3(p.max_pt * s),
        color: p.color,
        align: p.align,
        tracking: 0,
        lineHeight: 1.1,
        fit: {
          minPt: r3(p.min_pt * s),
          maxPt: r3(p.max_pt * s),
          minTracking: p.min_tracking,
          maxTracking: p.max_tracking,
          shrink: p.shrink_to_fit,
        },
      })),
    ],
  };
  return area ? fitDoc(doc, area) : doc;
}

/** An empty white document at the given size. */
export const blankDoc = (width: number, height: number): ArtworkDoc => ({
  version: 1,
  width,
  height,
  background: "#FFFFFF",
  templateId: null,
  elements: [],
});

/** Carries a design over to a new size: template art is rebuilt, the customer's words and images are kept. */
export function refitDoc(
  doc: ArtworkDoc,
  width: number,
  height: number,
  template: Template | null,
  area?: Pick<Area, "inset" | "outline">,
): ArtworkDoc {
  if (doc.width === width && doc.height === height) return area ? fitDoc(doc, area) : doc;
  const sx = width / doc.width;
  const sy = height / doc.height;
  const s = Math.min(sx, sy);
  const fresh = template ? docFromTemplate(template, width, height, area) : null;
  const elements: ArtElement[] = fresh ? fresh.elements.filter((e) => e.decor) : [];
  for (const e of doc.elements) {
    if (e.decor) continue;
    const twin = e.type === "text" && e.placeholder ? fresh?.elements.find((f) => f.id === e.id) : undefined;
    const at = { x: r3(e.x * sx), y: r3(e.y * sy) };
    if (e.type === "text" && e.placeholder && e.fit) {
      const fit = { ...e.fit, minPt: r3(e.fit.minPt * s), maxPt: r3(e.fit.maxPt * s) };
      elements.push(
        twin?.type === "text"
          ? { ...e, x: twin.x, y: twin.y, w: twin.w, h: twin.h, rotation: 0, fit: twin.fit }
          : { ...e, ...at, w: r3(e.w * sx), h: r3(e.h * sy), fit },
      );
    } else if (e.type === "text")
      elements.push({ ...e, ...at, w: r3(e.w * s), h: r3(e.h * s), sizePt: r3(e.sizePt * s) });
    else elements.push({ ...e, ...at, w: r3(e.w * s), h: r3(e.h * s) });
  }
  const out = { ...doc, width, height, elements };
  return area ? fitDoc(out, area) : out;
}

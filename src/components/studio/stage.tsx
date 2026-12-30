"use client";
import type { Canvas, FabricObject, TPointerEvent, TPointerEventInfo } from "fabric";
import { useEffect, useRef } from "react";
import { clampInto, isInside, outlinePath, type Area } from "@/lib/artwork/geometry";
import { layoutText } from "@/lib/artwork/text";
import type { ArtElement, ArtworkDoc } from "@/lib/artwork/types";
import { getFont, getImage } from "./fonts";

/** A Fabric object that carries its artwork element and last allowed position. */
type Art = FabricObject & {
  el: ArtElement;
  good: { left: number; top: number; scaleX: number; scaleY: number; angle: number };
  draw: ((c: CanvasRenderingContext2D) => void) | null;
};
/** Artwork, limits and callbacks passed in by the studio. */
export interface StageProps {
  doc: ArtworkDoc;
  area: Area;
  bleed: number;
  selected: string | null;
  zoom: number;
  tick: number;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<ArtElement>) => void;
  onZoom: (z: number) => void;
  onEdit: (id: string) => void;
  onBlocked: () => void;
}

/** What an element looks like, in mm around its own centre. Text is the print engine's own outline. */
function painter(e: ArtElement): Art["draw"] {
  if (e.type === "text") {
    const f = getFont(e.fontId);
    if (!f || !e.text.trim()) return null;
    const p = new Path2D(layoutText(f, e).path);
    return (c) => {
      c.fillStyle = e.color;
      c.fill(p);
    };
  }
  if (e.type === "image") {
    const i = getImage(e.fileId);
    return (
      i &&
      ((c) => {
        c.imageSmoothingQuality = "high";
        c.drawImage(i, -e.w / 2, -e.h / 2, e.w, e.h);
      })
    );
  }
  return (c) => {
    c.beginPath();
    if (e.shape === "ellipse") c.ellipse(0, 0, e.w / 2, e.h / 2, 0, 0, Math.PI * 2);
    else c.roundRect(-e.w / 2, -e.h / 2, e.w, e.h, e.radius);
    if (e.fill) {
      c.fillStyle = e.fill;
      c.fill();
    }
    if (e.stroke) {
      c.strokeStyle = e.stroke;
      c.lineWidth = e.strokeWidth;
      c.stroke();
    }
  };
}

/** The Fabric canvas. Objects live in millimetres; the viewport transform turns them into pixels. */
export default function Stage(props: StageProps) {
  /** The box the canvas fills. */
  const host = useRef<HTMLDivElement>(null);
  /** The canvas element. */
  const node = useRef<HTMLCanvasElement>(null);
  /** The Fabric canvas. */
  const fc = useRef<Canvas | null>(null);
  /** Creates a Fabric object from an artwork element. */
  const make = useRef<((e: ArtElement) => Art) | null>(null);
  /** Latest props, readable from Fabric's event handlers. */
  const live = useRef(props);
  /** How far the view has been dragged, in pixels. */
  const pan = useRef({ x: 0, y: 0 });
  /** Redraws the canvas from the artwork. */
  const sync = useRef<() => void>(() => {});
  useEffect(() => {
    live.current = props;
  });

  useEffect(() => {
    let dead = false;
    let ro: ResizeObserver | null = null;
    let canvas: Canvas | null = null;
    void import("fabric").then((fabric) => {
      if (dead || !node.current || !host.current) return;
      class ArtObject extends fabric.FabricObject {
        static type = "Art";
        declare el: ArtElement;
        declare draw: Art["draw"];
        _render(c: CanvasRenderingContext2D) {
          if (this.draw) this.draw(c);
          const e = this.el;
          if (e.type === "text" && e.placeholder && !this.draw) {
            c.strokeStyle = "rgba(197,138,80,.9)";
            c.lineWidth = 0.3;
            c.setLineDash([1.5, 1]);
            c.strokeRect(-e.w / 2, -e.h / 2, e.w, e.h);
            c.setLineDash([]);
          }
        }
      }
      make.current = (e) => {
        const fixedRatio = e.type === "image" || (e.type === "text" && !e.placeholder);
        const o = new ArtObject({
          left: e.x,
          top: e.y,
          width: e.w,
          height: e.h,
          angle: e.rotation,
          originX: "center",
          originY: "center",
          strokeWidth: 0,
          objectCaching: false,
          borderColor: "#C58A50",
          cornerColor: "#F3F0E9",
          cornerStrokeColor: "#101820",
          transparentCorners: false,
          cornerSize: 11,
          touchCornerSize: 28,
          borderScaleFactor: 1.5,
          lockScalingFlip: true,
          centeredRotation: true,
          selectable: !e.decor,
          evented: !e.decor,
          hoverCursor: "move",
        }) as unknown as Art;
        if (fixedRatio) o.setControlsVisibility({ ml: false, mr: false, mt: false, mb: false });
        o.el = e;
        o.draw = painter(e);
        o.good = { left: e.x, top: e.y, scaleX: 1, scaleY: 1, angle: e.rotation };
        return o;
      };
      canvas = new fabric.Canvas(node.current, {
        selection: false,
        selectionKey: null,
        uniformScaling: true,
        preserveObjectStacking: true,
        stopContextMenu: true,
        enableRetinaScaling: true,
      });
      fc.current = canvas;
      const c = canvas;

      /** Fits the artwork to the screen at the current zoom. */
      const view = () => {
        const { doc, bleed, zoom } = live.current;
        const W = host.current!.clientWidth;
        const H = host.current!.clientHeight;
        const padX = W < 640 ? 26 : 64;
        const padY = H < 480 ? 26 : 56;
        const s =
          Math.max(
            0.05,
            Math.min((W - padX * 2) / (doc.width + 2 * bleed), (H - padY * 2) / (doc.height + 2 * bleed)),
          ) * zoom;
        if (zoom <= 1) pan.current = { x: 0, y: 0 };
        c.setDimensions({ width: W, height: H });
        c.setViewportTransform([
          s,
          0,
          0,
          s,
          (W - doc.width * s) / 2 + pan.current.x,
          (H - doc.height * s) / 2 + pan.current.y,
        ]);
        c.requestRenderAll();
      };
      /** Position and size of an object in millimetres. */
      const box = (o: Art) => ({
        x: o.left,
        y: o.top,
        w: o.width * o.scaleX,
        h: o.height * o.scaleY,
        rotation: o.angle,
      });

      // Print-area lock: moves slide along the edge; resizes and turns stop at the last legal state.
      c.on("object:moving", ({ target }) => {
        const o = target as unknown as Art;
        const n = clampInto(box(o), live.current.area);
        if (n) {
          o.set({ left: n.x, top: n.y });
          o.good = { ...o.good, left: n.x, top: n.y };
        } else o.set(o.good);
        o.setCoords();
      });
      /** Undoes a resize or turn that would leave the print area. */
      const hold = ({ target }: { target: FabricObject }) => {
        const o = target as unknown as Art;
        if (isInside(box(o), live.current.area))
          o.good = { left: o.left, top: o.top, scaleX: o.scaleX, scaleY: o.scaleY, angle: o.angle };
        else {
          o.set(o.good);
          live.current.onBlocked();
        }
        o.setCoords();
      };
      c.on("object:scaling", hold);
      c.on("object:rotating", hold);
      c.on("object:modified", ({ target }) => {
        const o = target as unknown as Art;
        const e = o.el;
        const g = o.good;
        /** Rounds to a thousandth of a millimetre. */
        const r = (n: number) => Math.round(n * 1000) / 1000;
        const patch: Partial<ArtElement> = {
          x: r(g.left),
          y: r(g.top),
          rotation: r(((g.angle % 360) + 360) % 360),
        };
        if (g.scaleX !== 1 || g.scaleY !== 1) {
          if (e.type === "text" && !e.placeholder)
            Object.assign(patch, { sizePt: Math.round(e.sizePt * g.scaleX * 10) / 10 });
          else Object.assign(patch, { w: r(e.w * g.scaleX), h: r(e.h * g.scaleY) });
        }
        live.current.onChange(e.id, patch);
      });
      /** Tells the studio which element was selected. */
      const picked = () => {
        const o = c.getActiveObject() as unknown as Art | undefined;
        if (!syncing) live.current.onSelect(o?.el.id ?? null);
      };
      let syncing = false;
      c.on("selection:created", picked);
      c.on("selection:updated", picked);
      c.on("selection:cleared", picked);
      c.on("mouse:dblclick", ({ target }) => {
        if (target) live.current.onEdit((target as unknown as Art).el.id);
      });

      c.on("before:render", ({ ctx }) => {
        const { doc, bleed } = live.current;
        const v = c.viewportTransform;
        ctx.save();
        ctx.transform(...v);
        ctx.fillStyle = doc.background;
        ctx.fillRect(-bleed, -bleed, doc.width + 2 * bleed, doc.height + 2 * bleed);
        ctx.beginPath();
        ctx.rect(-bleed, -bleed, doc.width + 2 * bleed, doc.height + 2 * bleed);
        ctx.restore();
      });
      c.on("after:render", ({ ctx }) => {
        const { doc, bleed, area } = live.current;
        const v = c.viewportTransform;
        const px = 1 / v[0];
        const rect = `M${-bleed} ${-bleed}h${doc.width + 2 * bleed}v${doc.height + 2 * bleed}h${-doc.width - 2 * bleed}Z`;
        const cut = new Path2D(outlinePath(area.outline, doc.width, doc.height));
        ctx.save();
        ctx.transform(...v);
        const waste = new Path2D(rect);
        waste.addPath(cut);
        ctx.fillStyle = "rgba(38,50,61,.62)";
        ctx.fill(waste, "evenodd");
        ctx.lineWidth = 1.5 * px;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke(cut);
        ctx.lineWidth = 0.75 * px;
        ctx.strokeStyle = "#101820";
        ctx.stroke(cut);
        ctx.setLineDash([6 * px, 4 * px]);
        ctx.lineWidth = 1.25 * px;
        ctx.strokeStyle = "#C58A50";
        ctx.stroke(new Path2D(outlinePath(area.outline, doc.width, doc.height, -area.inset)));
        ctx.restore();
      });

      // Wheel with Ctrl zooms; dragging empty space pans once zoomed in.
      c.on("mouse:wheel", ({ e }) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          live.current.onZoom(Math.min(6, Math.max(0.5, live.current.zoom * (e.deltaY < 0 ? 1.12 : 0.9))));
        }
      });
      let from: { x: number; y: number } | null = null;
      /** Pointer position on the canvas. */
      const pt = (i: TPointerEventInfo<TPointerEvent>) => ({ x: i.viewportPoint.x, y: i.viewportPoint.y });
      c.on("mouse:down", (i) => {
        if (!i.target && live.current.zoom > 1) from = pt(i);
      });
      c.on("mouse:move", (i) => {
        if (!from) return;
        const p = pt(i);
        pan.current = { x: pan.current.x + p.x - from.x, y: pan.current.y + p.y - from.y };
        from = p;
        view();
      });
      c.on("mouse:up", () => {
        from = null;
      });

      sync.current = () => {
        syncing = true;
        const { doc, selected } = live.current;
        c.remove(...c.getObjects());
        const objs = doc.elements.map((e) => make.current!(e));
        c.add(...(objs as unknown as FabricObject[]));
        const a = objs.find((o) => o.el.id === selected);
        if (a) c.setActiveObject(a as unknown as FabricObject);
        else c.discardActiveObject();
        syncing = false;
        view();
      };
      ro = new ResizeObserver(view);
      ro.observe(host.current);
      sync.current();
      host.current.dataset.ready = "true";
    });
    return () => {
      dead = true;
      ro?.disconnect();
      fc.current = null;
      sync.current = () => {};
      void canvas?.dispose();
    };
  }, []);

  const { doc, selected, zoom, tick, area, bleed } = props;
  useEffect(() => {
    sync.current();
  }, [doc, selected, zoom, tick, area, bleed]);
  return (
    <div ref={host} data-testid="stage" className="absolute inset-0 touch-none overflow-hidden">
      <canvas
        ref={node}
        aria-label="Artwork canvas. Use the Layers panel and the position fields to edit with a keyboard"
      />
    </div>
  );
}

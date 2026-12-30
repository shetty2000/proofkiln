import { z } from "zod";
import { FONT_IDS } from "../fonts";

/**
 * Artwork document. This, not Fabric's JSON, is what gets stored: every length is in mm and
 * every element is positioned by its centre, so the editor, proof renderer and print
 * renderer all read the same numbers.
 */
const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
/** A position in millimetres. */
const mm = z.number().finite().min(-5000).max(5000);
/** A length in millimetres; always above zero. */
const len = z.number().finite().positive().max(5000);
/** Fields every element has. */
const base = {
  id: z.string().min(1).max(64),
  x: mm,
  y: mm,
  w: len,
  h: len,
  rotation: z.number().finite().min(-360).max(360).default(0),
  /** part of the template artwork: fixed, may run into the bleed, must match the template */
  decor: z.boolean().optional(),
};

/** How text may be resized and spaced to fit its box. */
export const fitSchema = z.object({
  minPt: z.number().positive().max(5000),
  maxPt: z.number().positive().max(5000),
  /** thousandths of an em */
  minTracking: z.number().int().min(-200).max(1000),
  maxTracking: z.number().int().min(-200).max(1000),
  shrink: z.boolean(),
});
/** Text fitting rule. */
export type FitRule = z.infer<typeof fitSchema>;

/** A piece of text. */
export const textElement = z.object({
  ...base,
  type: z.literal("text"),
  text: z.string().max(500),
  fontId: z.enum(FONT_IDS),
  sizePt: z.number().positive().max(5000),
  color: hex,
  align: z.enum(["left", "center", "right"]),
  tracking: z.number().int().min(-200).max(1000).default(0),
  lineHeight: z.number().min(0.6).max(3).default(1.1),
  /** set for template placeholders: the box is fixed and the text is fitted inside it */
  placeholder: z.string().max(64).optional(),
  label: z.string().max(80).optional(),
  required: z.boolean().optional(),
  fit: fitSchema.optional(),
});
/** A placed picture. */
export const imageElement = z.object({
  ...base,
  type: z.literal("image"),
  fileId: z.uuid(),
  name: z.string().max(200).default("Image"),
});
/** A rectangle or oval. */
export const shapeElement = z.object({
  ...base,
  type: z.literal("shape"),
  shape: z.enum(["rect", "ellipse"]),
  fill: hex.nullable(),
  stroke: hex.nullable().default(null),
  strokeWidth: z.number().min(0).max(100).default(0),
  radius: z.number().min(0).max(1000).default(0),
});
/** Any artwork element. */
export const elementSchema = z.discriminatedUnion("type", [textElement, imageElement, shapeElement]);
/** A complete design. Used to check everything sent by the browser. */
export const docSchema = z.object({
  version: z.literal(1),
  width: len,
  height: len,
  background: hex,
  templateId: z.uuid().nullable().default(null),
  elements: z.array(elementSchema).max(150),
});

/** Text element type. */
export type TextElement = z.infer<typeof textElement>;
/** Picture element type. */
export type ImageElement = z.infer<typeof imageElement>;
/** Shape element type. */
export type ShapeElement = z.infer<typeof shapeElement>;
/** Any element type. */
export type ArtElement = z.infer<typeof elementSchema>;
/** Design document type. */
export type ArtworkDoc = z.infer<typeof docSchema>;

/** A box in a template that customers, or a CSV, fill with text. */
export interface TemplatePlaceholder {
  id?: string;
  key: string;
  label: string;
  default_value: string;
  x_mm: number;
  y_mm: number;
  width_mm: number;
  height_mm: number;
  font_id: string;
  color: string;
  align: "left" | "center" | "right";
  min_pt: number;
  max_pt: number;
  min_tracking: number;
  max_tracking: number;
  shrink_to_fit: boolean;
  required: boolean;
  sort_order: number;
}
/** Starting artwork for a product. */
export interface Template {
  id: string;
  product_id: string;
  product_name?: string;
  name: string;
  description: string;
  width_mm: number;
  height_mm: number;
  bleed_mm: number;
  safe_mm: number;
  min_text_pt: number;
  max_text_pt: number;
  background: string;
  artwork: ArtElement[];
  is_active: boolean;
  sort_order: number;
  placeholders: TemplatePlaceholder[];
}

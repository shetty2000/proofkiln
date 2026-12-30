/**
 * Starter catalogue loaded into an empty database: divisions, materials, products, prices and
 * templates. Everything here can be edited afterwards in the admin console.
 */
import { BRAND } from "@/lib/brand";

/** Brand dark. */
const INK = "#101820";
/** Brand colours used by the templates. */
const GREEN = "#244A40";
/** Brand accent. */
const COPPER = "#C58A50";
/** Brand light neutral. */
const WARM = "#F3F0E9";
/** Plain white. */
const WHITE = "#FFFFFF";

/** Starting settings: key, value, description, and whether the browser may see it. */
export const settings = [
  ["business_name", BRAND, "Name on invoices and emails", true],
  ["currency", "GBP", "ISO currency code for new orders", true],
  ["locale", "en-GB", "Number and currency formatting", true],
  ["tax_label", "VAT", "Name of the sales tax", true],
  ["tax_rate_bps", 2000, "Sales tax rate in basis points (2000 = 20%)", true],
  ["contact_email", "", "Public contact address", true],
  ["business_address", "", "Printed on invoices", false],
  ["tax_number", "", "Your tax registration number, printed on invoices", false],
  ["max_upload_mb", 25, "Largest artwork upload in MB", true],
  ["max_csv_rows", 1000, "Most rows accepted in one CSV merge", true],
] as const;

/** Divisions: address, name, file name part, tagline, description, picture. */
export const categories = [
  [
    "labels-stickers",
    "Labels & Stickers",
    "Labels",
    "Bottles, boxes, jars and kit",
    "Cut to any size and shape, on paper, vinyl or kraft. Order a short run for a test batch or thousands on a roll.",
    "d_labels",
  ],
  [
    "race-event-numbers",
    "Race & Event Numbers",
    "RaceNumbers",
    "One file in, every runner out",
    "Tear-proof bibs and passes. Upload your entry list and each row becomes its own numbered, named print file.",
    "d_race",
  ],
  [
    "mtb-boards",
    "MTB Boards",
    "MTBBoards",
    "Number boards that survive the mud",
    "Contoured handlebar and side plates in rigid plastic, printed with rider numbers and names from your start list.",
    "d_mtb",
  ],
  [
    "stamps",
    "Stamps",
    "Stamps",
    "A mark you make a thousand times",
    "Rubber stamps cut from your artwork, on a turned wooden handle or a self-inking mount.",
    "d_stamps",
  ],
  [
    "trophies",
    "Trophies",
    "Trophies",
    "Engraved for the people who earned it",
    "Cups with engraved plates and cut acrylic awards. Personalise a whole prize table from one list.",
    "d_trophies",
  ],
  [
    "laser-cut-work",
    "Laser-Cut Work",
    "LaserCut",
    "Timber and acrylic, cut and engraved",
    "Signs, tags and shapes in birch, walnut and acrylic, cut and engraved from the artwork you design here.",
    "d_laser",
  ],
] as const;

/** Materials: code, name, description, swatch colour. */
export const materials = [
  ["gloss-paper", "Gloss paper", "Smooth, bright, for indoor use", "#FAFAF7"],
  ["white-vinyl", "White vinyl", "Waterproof and tear-resistant", "#FFFFFF"],
  ["kraft", "Brown kraft", "Uncoated, natural finish", "#B98F62"],
  ["clear-film", "Clear film", "Transparent, for glass", "#DDE7E4"],
  ["synthetic-paper", "Synthetic paper", "Tear-proof and sweat-proof", "#F7F7F5"],
  ["recycled-card", "Recycled card", "Sturdy uncoated board", "#D9CBB2"],
  ["pvc-card", "Rigid PVC", "Wipe-clean plastic card", "#EFF1F1"],
  ["fluted-2mm", "Fluted plastic 2 mm", "Light, flexes around bars", "#E9ECEA"],
  ["fluted-4mm", "Fluted plastic 4 mm", "Stiffer, for repeat events", "#DDE2E0"],
  ["laser-rubber", "Laser rubber", "Crisp and hard-wearing", "#8A3324"],
  ["photopolymer", "Clear polymer", "See through to position it", "#CFE0DA"],
  ["brass", "Brushed brass", "Warm metal, dark engraving", "#C9A15C"],
  ["aluminium", "Satin aluminium", "Cool metal, dark engraving", "#C4C9CC"],
  ["clear-acrylic", "Clear acrylic", "Polished edges", "#D5E4E1"],
  ["birch-ply", "Birch ply", "Pale grain, dark cut edge", "#DDB987"],
  ["walnut-ply", "Walnut ply", "Deep brown grain", "#6D4327"],
] as const;

/** Shorthand for one option choice. */
const c = (
  value: string,
  label: string,
  charge: "none" | "per_unit" | "per_order" | "percent" = "none",
  amount = 0,
  outline?: string,
) => ({ value, label, charge, amount, ...(outline ? { outline } : {}) });
/** A product option. */
type Opt = { key: string; label: string; help?: string; def: string; choices: ReturnType<typeof c>[] };
/** Cut-shape option shared by several products. */
const shape: Opt = {
  key: "shape",
  label: "Shape",
  def: "rounded",
  choices: [
    c("rect", "Square corners", "none", 0, "rect"),
    c("rounded", "Rounded corners", "none", 0, "rounded"),
    c("oval", "Oval or circle", "percent", 500, "ellipse"),
  ],
};

/** A template placeholder; `box` is left, top, width, height in mm. */
export interface SeedPlaceholder {
  key: string;
  label: string;
  value: string;
  box: [number, number, number, number];
  font?: string;
  color?: string;
  align?: "left" | "center" | "right";
  pt: [number, number];
  track?: [number, number];
}
/** A template with its shapes and placeholders. */
export interface SeedTemplate {
  name: string;
  description: string;
  bg: string;
  art: Record<string, unknown>[];
  ph: SeedPlaceholder[];
}
/** A product. Number groups are smallest, largest and default. */
export interface SeedProduct {
  slug: string;
  cat: string;
  name: string;
  image: string;
  summary: string;
  description: string;
  featured?: boolean;
  w: [number, number, number];
  h: [number, number, number];
  step?: number;
  presets: [string, number, number][];
  orient: string[];
  qty: [number, number, number];
  outline?: string;
  bleed: number;
  safe: number;
  dpi: number;
  cut?: boolean;
  csv?: boolean;
  mats: [string, number][];
  opts: Opt[];
  price: [number, number, number];
  tiers?: [number, number][];
  templates: SeedTemplate[];
}
/** Counter for unique shape ids. */
let n = 0;
/** Shorthand for a fixed rectangle. */
const rect = (x: number, y: number, w: number, h: number, fill: string | null, extra = {}) => ({
  id: `art-${++n}`,
  type: "shape",
  shape: "rect",
  x: x + w / 2,
  y: y + h / 2,
  w,
  h,
  rotation: 0,
  fill,
  stroke: null,
  strokeWidth: 0,
  radius: 0,
  decor: true,
  ...extra,
});
/** Shorthand for a fixed oval. */
const oval = (cx: number, cy: number, w: number, h: number, fill: string | null, extra = {}) => ({
  ...rect(cx - w / 2, cy - h / 2, w, h, fill, extra),
  shape: "ellipse",
});

/** Default volume discounts: quantity and basis points. */
export const houseTiers: [number, number][] = [
  [100, 500],
  [250, 1000],
  [500, 1500],
  [1000, 2000],
];

/** The starting products. */
export const products: SeedProduct[] = [
  {
    slug: "custom-labels",
    cat: "labels-stickers",
    name: "Custom Labels",
    image: "labels",
    featured: true,
    summary: "Any size, any shape, cut to your outline.",
    description:
      "Flat-cut labels for bottles, jars, boxes and equipment. Set the exact size you need, pick a shape, and design inside the cut line.",
    w: [20, 300, 100],
    h: [20, 300, 70],
    presets: [
      ["Jar lid", 50, 50],
      ["Bottle", 100, 70],
      ["Box", 150, 100],
    ],
    orient: ["landscape", "portrait"],
    qty: [25, 20000, 25],
    bleed: 2,
    safe: 2,
    dpi: 300,
    cut: true,
    mats: [
      ["gloss-paper", 900],
      ["white-vinyl", 1600],
      ["kraft", 1100],
      ["clear-film", 1900],
    ],
    opts: [
      shape,
      {
        key: "finish",
        label: "Finish",
        def: "none",
        choices: [
          c("none", "No laminate"),
          c("matt", "Matt laminate", "percent", 1500),
          c("gloss", "Gloss laminate", "percent", 1500),
        ],
      },
    ],
    price: [4, 900, 1500],
    templates: [
      {
        name: "Small batch",
        description: "Band and rule, for food and drink",
        bg: GREEN,
        art: [rect(-2, 44, 104, 28, COPPER), rect(8, 40, 84, 0.6, WARM)],
        ph: [
          {
            key: "brand",
            label: "Brand name",
            value: "Harrow",
            box: [8, 8, 84, 24],
            pt: [14, 72],
            color: WARM,
            track: [-20, 60],
          },
          {
            key: "product",
            label: "Product",
            value: "Dry cider",
            box: [12, 32.5, 76, 6],
            font: "barlow-condensed",
            pt: [8, 16],
            color: WARM,
            track: [0, 200],
          },
          {
            key: "detail",
            label: "Detail line",
            value: "Batch 0147 · 330 ml",
            box: [10, 50, 80, 9],
            font: "barlow-condensed",
            pt: [8, 20],
            color: INK,
          },
        ],
      },
      {
        name: "Workshop mark",
        description: "Two centred lines on white",
        bg: WHITE,
        art: [rect(6, 33, 88, 1, COPPER)],
        ph: [
          {
            key: "line1",
            label: "Top line",
            value: "Oak & Iron",
            box: [8, 9, 84, 21],
            font: "dm-serif",
            pt: [12, 60],
            color: INK,
          },
          {
            key: "line2",
            label: "Bottom line",
            value: "Workshop supplies",
            box: [10, 39, 80, 14],
            font: "poppins",
            pt: [7, 24],
            color: GREEN,
          },
        ],
      },
    ],
  },
  {
    slug: "roll-labels",
    cat: "labels-stickers",
    name: "Roll Labels",
    image: "rolls",
    summary: "Long runs on a core, ready for the applicator.",
    description:
      "Labels supplied on a roll for hand or machine application. The better choice once a run passes a few hundred.",
    w: [25, 150, 80],
    h: [20, 100, 50],
    presets: [
      ["Small", 50, 30],
      ["Standard", 80, 50],
      ["Shipping", 150, 100],
    ],
    orient: ["landscape"],
    qty: [250, 50000, 250],
    bleed: 2,
    safe: 2,
    dpi: 300,
    cut: true,
    mats: [
      ["gloss-paper", 600],
      ["white-vinyl", 1100],
      ["kraft", 750],
    ],
    opts: [
      shape,
      { key: "core", label: "Core size", def: "76", choices: [c("38", "38 mm core"), c("76", "76 mm core")] },
    ],
    price: [2, 1800, 3000],
    tiers: [
      [1000, 1000],
      [2500, 1800],
      [5000, 2500],
      [10000, 3200],
    ],
    templates: [
      {
        name: "Panel",
        description: "Solid colour with one strong name",
        bg: COPPER,
        art: [],
        ph: [
          {
            key: "brand",
            label: "Brand name",
            value: "Harrow",
            box: [6, 8, 68, 22],
            pt: [12, 64],
            color: INK,
            track: [-20, 80],
          },
          {
            key: "detail",
            label: "Detail line",
            value: "Small batch",
            box: [10, 34, 60, 8],
            font: "barlow-condensed",
            pt: [7, 18],
            color: INK,
            track: [0, 150],
          },
        ],
      },
    ],
  },
  {
    slug: "race-bibs",
    cat: "race-event-numbers",
    name: "Race Bibs",
    image: "race",
    featured: true,
    summary: "Numbers and names merged straight from your entry list.",
    description:
      "Tear-proof running bibs. Design one, upload the entry list as a CSV, and every runner gets their own numbered print file.",
    w: [150, 300, 210],
    h: [120, 240, 175],
    presets: [
      ["Compact", 180, 150],
      ["Standard", 210, 175],
      ["Large", 240, 200],
    ],
    orient: ["landscape"],
    qty: [5, 10000, 1],
    bleed: 3,
    safe: 5,
    dpi: 300,
    csv: true,
    mats: [
      ["synthetic-paper", 700],
      ["recycled-card", 500],
    ],
    opts: [
      {
        key: "holes",
        label: "Pin holes",
        def: "four",
        choices: [c("none", "No holes"), c("four", "Four punched holes", "per_unit", 2)],
      },
      {
        key: "tear_tag",
        label: "Tear-off tag",
        help: "A perforated strip for bag drop or timing",
        def: "no",
        choices: [c("no", "None"), c("yes", "Perforated tag", "per_unit", 6)],
      },
    ],
    price: [12, 1500, 2000],
    templates: [
      {
        name: "Trail classic",
        description: "Event header, big number, name bar",
        bg: WHITE,
        art: [rect(-3, -3, 216, 39, GREEN), rect(-3, 142, 216, 36, INK)],
        ph: [
          {
            key: "event",
            label: "Event",
            value: "Ridgeline 25K",
            box: [10, 8, 190, 22],
            pt: [14, 66],
            color: WHITE,
            track: [0, 60],
          },
          {
            key: "number",
            label: "Race number",
            value: "4207",
            box: [12, 44, 186, 90],
            pt: [90, 380],
            color: INK,
            track: [-10, 60],
          },
          {
            key: "name",
            label: "Runner name",
            value: "Morgan",
            box: [12, 147, 186, 21],
            font: "barlow-condensed",
            pt: [18, 62],
            color: WARM,
            track: [-20, 120],
          },
        ],
      },
      {
        name: "Clean start",
        description: "Number and name, nothing else",
        bg: WARM,
        art: [rect(-3, 128, 216, 3, COPPER)],
        ph: [
          {
            key: "number",
            label: "Race number",
            value: "118",
            box: [12, 14, 186, 106],
            pt: [100, 420],
            color: GREEN,
            track: [-30, 40],
          },
          {
            key: "name",
            label: "Runner name",
            value: "Priya",
            box: [12, 138, 186, 26],
            pt: [18, 74],
            color: INK,
            track: [-10, 60],
          },
        ],
      },
    ],
  },
  {
    slug: "event-passes",
    cat: "race-event-numbers",
    name: "Event Passes",
    image: "pass",
    summary: "Crew, marshal and guest passes, each one named.",
    description:
      "Rigid passes for lanyards. Merge names and roles from a CSV so the whole crew is printed in one job.",
    w: [90, 160, 124],
    h: [60, 110, 86],
    presets: [
      ["Standard", 124, 86],
      ["Large", 148, 105],
    ],
    orient: ["landscape", "portrait"],
    qty: [10, 5000, 1],
    outline: "rounded",
    bleed: 3,
    safe: 5,
    dpi: 300,
    csv: true,
    cut: true,
    mats: [
      ["pvc-card", 2600],
      ["recycled-card", 1200],
    ],
    opts: [
      {
        key: "lanyard",
        label: "Lanyard",
        def: "none",
        choices: [
          c("none", "No lanyard"),
          c("black", "Black lanyard", "per_unit", 45),
          c("green", "Green lanyard", "per_unit", 45),
        ],
      },
    ],
    price: [20, 1200, 1500],
    templates: [
      {
        name: "Crew pass",
        description: "Event, name and role",
        bg: GREEN,
        art: [rect(-3, 50, 130, 39, WARM)],
        ph: [
          {
            key: "event",
            label: "Event",
            value: "Ridgeline",
            box: [8, 12, 108, 30],
            pt: [16, 80],
            color: WARM,
          },
          {
            key: "name",
            label: "Name",
            value: "Sam Okafor",
            box: [8, 55, 108, 13],
            pt: [12, 36],
            color: INK,
          },
          {
            key: "role",
            label: "Role",
            value: "Marshal",
            box: [8, 70.5, 108, 9],
            font: "barlow-condensed",
            pt: [9, 24],
            color: GREEN,
            track: [0, 150],
          },
        ],
      },
    ],
  },
  {
    slug: "mtb-handlebar-boards",
    cat: "mtb-boards",
    name: "Handlebar Number Boards",
    image: "mtb",
    featured: true,
    summary: "Contoured plates that stay readable at speed.",
    description:
      "Rigid number boards shaped to clear cables and brake hoses, with slots for zip ties. Merge rider numbers and names from your start list.",
    w: [160, 260, 200],
    h: [130, 220, 160],
    presets: [
      ["Standard", 200, 160],
      ["Large", 230, 185],
    ],
    orient: ["landscape"],
    qty: [10, 5000, 1],
    outline: "plate",
    bleed: 3,
    safe: 6,
    dpi: 300,
    csv: true,
    cut: true,
    mats: [
      ["fluted-2mm", 1300],
      ["fluted-4mm", 1900],
    ],
    opts: [
      {
        key: "ties",
        label: "Zip ties",
        def: "none",
        choices: [c("none", "Not included"), c("three", "Three per board", "per_unit", 12)],
      },
    ],
    price: [35, 1800, 2500],
    templates: [
      {
        name: "Enduro",
        description: "Series header, plate number, category",
        bg: COPPER,
        art: [rect(-3, -3, 206, 38, INK), rect(-3, 128, 206, 35, GREEN)],
        ph: [
          {
            key: "series",
            label: "Series",
            value: "Enduro series",
            box: [22, 9, 156, 20],
            pt: [14, 60],
            color: WARM,
            track: [0, 60],
          },
          {
            key: "number",
            label: "Rider number",
            value: "73",
            box: [22, 41, 156, 80],
            pt: [80, 330],
            color: INK,
            track: [-30, 40],
          },
          {
            key: "name",
            label: "Rider name",
            value: "Ade Mensah",
            box: [46, 132, 108, 17],
            font: "barlow-condensed",
            pt: [14, 48],
            color: WARM,
            track: [-20, 100],
          },
        ],
      },
    ],
  },
  {
    slug: "mtb-side-plates",
    cat: "mtb-boards",
    name: "MTB Side Plates",
    image: "mtb2",
    summary: "Smaller plates for frames and seat posts.",
    description: "A compact version of the handlebar board for side-on timing cameras and commissaires.",
    w: [90, 150, 120],
    h: [70, 120, 96],
    presets: [["Standard", 120, 96]],
    orient: ["landscape"],
    qty: [10, 5000, 1],
    outline: "plate",
    bleed: 3,
    safe: 4,
    dpi: 300,
    csv: true,
    cut: true,
    mats: [["fluted-2mm", 1300]],
    opts: [],
    price: [28, 1500, 2000],
    templates: [
      {
        name: "Side number",
        description: "Just the number",
        bg: WARM,
        art: [rect(-3, -3, 126, 21, GREEN)],
        ph: [
          {
            key: "number",
            label: "Rider number",
            value: "208",
            box: [14, 23, 92, 50],
            pt: [50, 220],
            color: INK,
            track: [-30, 40],
          },
        ],
      },
    ],
  },
  {
    slug: "rubber-stamps",
    cat: "stamps",
    name: "Rubber Stamps",
    image: "stamps",
    featured: true,
    summary: "Your mark, cut in rubber and mounted.",
    description:
      "Design in one solid colour. Fine detail is engraved, so keep strokes above half a millimetre. The ink colour is chosen below, not in the artwork.",
    w: [20, 90, 60],
    h: [10, 60, 40],
    presets: [
      ["Address", 60, 25],
      ["Logo", 60, 40],
      ["Round", 40, 40],
    ],
    orient: ["landscape"],
    qty: [1, 200, 1],
    bleed: 0,
    safe: 1.5,
    dpi: 600,
    cut: true,
    mats: [
      ["laser-rubber", 9000],
      ["photopolymer", 12000],
    ],
    opts: [
      { ...shape, def: "rect" },
      {
        key: "mount",
        label: "Mount",
        def: "wood",
        choices: [
          c("wood", "Turned wooden handle"),
          c("self", "Self-inking", "per_unit", 600),
          c("none", "Unmounted", "percent", 0),
        ],
      },
      {
        key: "ink",
        label: "Ink",
        def: "black",
        choices: [c("black", "Black"), c("green", "Green"), c("red", "Red")],
      },
    ],
    price: [1200, 0, 0],
    tiers: [
      [5, 500],
      [10, 1000],
      [25, 1500],
    ],
    templates: [
      {
        name: "Maker's mark",
        description: "Name over a line of detail",
        bg: WHITE,
        art: [],
        ph: [
          {
            key: "name",
            label: "Name",
            value: "Oak & Iron",
            box: [4, 6, 52, 17],
            pt: [10, 44],
            color: "#000000",
            track: [-10, 40],
          },
          {
            key: "detail",
            label: "Detail line",
            value: "Joinery Ltd",
            box: [6, 26, 48, 7],
            font: "barlow-condensed",
            pt: [6.5, 16],
            color: "#000000",
            track: [0, 200],
          },
        ],
      },
    ],
  },
  {
    slug: "engraved-cups",
    cat: "trophies",
    name: "Engraved Cups",
    image: "trophies",
    featured: true,
    summary: "A metal cup on walnut with a personalised plate.",
    description:
      "You are designing the engraved plate on the base. Upload your results sheet to engrave a different name on every cup.",
    w: [60, 140, 100],
    h: [20, 50, 30],
    presets: [
      ["Small", 80, 24],
      ["Standard", 100, 30],
    ],
    orient: ["landscape"],
    qty: [1, 500, 1],
    bleed: 0,
    safe: 2.5,
    dpi: 600,
    csv: true,
    mats: [
      ["brass", 30000],
      ["aluminium", 24000],
    ],
    opts: [
      {
        key: "cup",
        label: "Cup height",
        def: "180",
        choices: [
          c("180", "180 mm"),
          c("240", "240 mm", "per_unit", 900),
          c("300", "300 mm", "per_unit", 2100),
        ],
      },
    ],
    price: [1900, 0, 0],
    tiers: [
      [10, 500],
      [25, 1000],
      [50, 1500],
    ],
    templates: [
      {
        name: "Podium plate",
        description: "Event over award",
        bg: "#D9A066",
        art: [rect(1.5, 1.5, 97, 27, null, { stroke: "#3A2412", strokeWidth: 0.4 })],
        ph: [
          {
            key: "event",
            label: "Event",
            value: "Ridgeline 25K",
            box: [6, 4.5, 88, 11],
            font: "dm-serif",
            pt: [9, 30],
            color: "#2A190C",
          },
          {
            key: "award",
            label: "Award",
            value: "First female finisher",
            box: [6, 17.5, 88, 7],
            font: "barlow-condensed",
            pt: [7, 18],
            color: "#2A190C",
            track: [0, 60],
          },
        ],
      },
    ],
  },
  {
    slug: "acrylic-awards",
    cat: "trophies",
    name: "Acrylic Awards",
    image: "acrylic",
    summary: "Cut acrylic on a walnut base.",
    description:
      "Engraved acrylic blades with polished edges. White in your artwork is engraved; the dark background here only shows it up on screen.",
    w: [120, 260, 200],
    h: [90, 200, 140],
    presets: [["Standard", 200, 140]],
    orient: ["portrait", "landscape"],
    qty: [1, 300, 1],
    bleed: 0,
    safe: 8,
    dpi: 400,
    csv: true,
    cut: true,
    mats: [["clear-acrylic", 18000]],
    opts: [
      {
        key: "base",
        label: "Base",
        def: "walnut",
        choices: [c("walnut", "Walnut"), c("none", "No base", "none")],
      },
    ],
    price: [1600, 0, 0],
    tiers: [
      [10, 500],
      [25, 1000],
      [50, 1500],
    ],
    templates: [
      {
        name: "Winner",
        description: "Award, name and event",
        bg: GREEN,
        art: [],
        ph: [
          {
            key: "award",
            label: "Award",
            value: "Winner",
            box: [15, 25, 170, 45],
            pt: [30, 150],
            color: WHITE,
          },
          {
            key: "name",
            label: "Name",
            value: "Ines Duarte",
            box: [15, 78, 170, 22],
            font: "barlow-condensed",
            pt: [16, 60],
            color: WHITE,
          },
          {
            key: "event",
            label: "Event",
            value: "Enduro series",
            box: [15, 106, 170, 14],
            font: "barlow-condensed",
            pt: [12, 34],
            color: WHITE,
            track: [0, 200],
          },
        ],
      },
    ],
  },
  {
    slug: "laser-cut-signs",
    cat: "laser-cut-work",
    name: "Laser-Cut Signs",
    image: "laser",
    featured: true,
    summary: "Timber and acrylic signs, cut to shape.",
    description:
      "Signs engraved and cut from sheet. Dark areas of the artwork are engraved, the outline is cut through.",
    w: [100, 600, 300],
    h: [100, 400, 200],
    presets: [
      ["Door", 200, 200],
      ["Counter", 300, 200],
      ["Wall", 600, 400],
    ],
    orient: ["landscape", "portrait"],
    qty: [1, 500, 1],
    bleed: 0,
    safe: 6,
    dpi: 300,
    cut: true,
    mats: [
      ["birch-ply", 7000],
      ["walnut-ply", 12000],
      ["clear-acrylic", 9500],
    ],
    opts: [
      shape,
      {
        key: "fixing",
        label: "Fixing",
        def: "none",
        choices: [
          c("none", "No holes"),
          c("two", "Two drilled holes", "per_unit", 80),
          c("standoff", "Stand-off kit", "per_unit", 450),
        ],
      },
    ],
    price: [700, 600, 1500],
    tiers: [
      [10, 500],
      [50, 1000],
      [100, 1500],
    ],
    templates: [
      {
        name: "House sign",
        description: "Name with a line beneath",
        bg: "#DDB987",
        art: [],
        ph: [
          {
            key: "name",
            label: "Name",
            value: "Ridge House",
            box: [30, 45, 240, 65],
            font: "dm-serif",
            pt: [40, 200],
            color: "#2A190C",
          },
          {
            key: "line",
            label: "Second line",
            value: "Est. 2026",
            box: [60, 125, 180, 28],
            font: "barlow-condensed",
            pt: [24, 80],
            color: "#2A190C",
            track: [0, 200],
          },
        ],
      },
    ],
  },
  {
    slug: "laser-cut-tags",
    cat: "laser-cut-work",
    name: "Laser-Cut Tags",
    image: "tags",
    summary: "Small tags for product, plants, keys and kit.",
    description: "Engraved tags with an optional hole. Merge a CSV to number them or name each one.",
    w: [30, 150, 80],
    h: [20, 100, 45],
    presets: [
      ["Key", 60, 30],
      ["Swing tag", 80, 45],
    ],
    orient: ["landscape"],
    qty: [10, 5000, 1],
    outline: "rounded",
    bleed: 0,
    safe: 3,
    dpi: 400,
    csv: true,
    cut: true,
    mats: [
      ["birch-ply", 5200],
      ["walnut-ply", 9000],
      ["clear-acrylic", 7000],
    ],
    opts: [
      {
        key: "hole",
        label: "Hole",
        def: "yes",
        choices: [c("no", "None"), c("yes", "4 mm hole", "per_unit", 3)],
      },
    ],
    price: [30, 800, 1200],
    templates: [
      {
        name: "Numbered tag",
        description: "Name and number",
        bg: "#DDB987",
        art: [oval(9, 22.5, 4, 4, "#6D4327")],
        ph: [
          {
            key: "name",
            label: "Name",
            value: "Field kit",
            box: [15, 7, 60, 16],
            pt: [10, 40],
            color: "#2A190C",
          },
          {
            key: "number",
            label: "Number",
            value: "No. 014",
            box: [15, 27, 60, 9],
            font: "courier-prime",
            pt: [8, 22],
            color: "#2A190C",
          },
        ],
      },
    ],
  },
];

/** Artwork fonts. The same TTF drives the editor, the proof and the print file. All SIL OFL. */
export const FONTS = [
  { id: "anton", name: "Anton", file: "Anton-Regular.ttf" },
  { id: "archivo-black", name: "Archivo Black", file: "ArchivoBlack-Regular.ttf" },
  { id: "bebas", name: "Bebas Neue", file: "BebasNeue-Regular.ttf" },
  { id: "barlow-condensed", name: "Barlow Condensed", file: "BarlowCondensed-SemiBold.ttf" },
  { id: "poppins", name: "Poppins", file: "Poppins-Regular.ttf" },
  { id: "poppins-bold", name: "Poppins Bold", file: "Poppins-Bold.ttf" },
  { id: "dm-serif", name: "DM Serif Display", file: "DMSerifDisplay-Regular.ttf" },
  { id: "saira-stencil", name: "Saira Stencil", file: "SairaStencilOne-Regular.ttf" },
  { id: "courier-prime", name: "Courier Prime Bold", file: "CourierPrime-Bold.ttf" },
  { id: "lobster", name: "Lobster", file: "Lobster-Regular.ttf" },
  { id: "great-vibes", name: "Great Vibes", file: "GreatVibes-Regular.ttf" },
] as const;
/** Id of an artwork font. */
export type FontId = (typeof FONTS)[number]["id"];
/** All font ids, used to check submitted designs. */
export const FONT_IDS = FONTS.map((f) => f.id) as [FontId, ...FontId[]];
/** File name of a font, or null if the id is unknown. */
export const fontFile = (id: string) => FONTS.find((f) => f.id === id)?.file ?? null;

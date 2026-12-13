import type { Cheese } from "./types";

/** The drawing on every cheese is a diagram of its census record, not a
 *  likeness of the product: the form follows the family and rind, the colour
 *  follows the type's usual make unless the name says otherwise ("White
 *  Cheddar"), and every mark inside it is a field — eyes for a Swiss, veins
 *  for a blue, flecks for each add-in. This file decides WHAT is drawn, as a
 *  pure function of the record (so it is testable and two renders of one
 *  cheese always agree); components/Wedge.tsx decides how it looks. */

export type WedgeForm =
  | "wedge" // cut from a wheel: rind on the back and the flat faces
  | "block" // cut from a block or loaf
  | "round" // a whole small wheel
  | "ball"
  | "mound" // a spooned fresh cheese
  | "curds"
  | "tub"
  | "sticks"
  | "slab"; // a baked bread cheese

export type FleckShape = "dot" | "sliver" | "seed";

export interface Fleck {
  term: string;
  color: string;
  shape: FleckShape;
}

export interface WedgeSpec {
  form: WedgeForm;
  /** The body of the cheese. */
  paste: string;
  /** A second tone marbled through it (Colby Jack), or null. */
  marble: string | null;
  /** The outside, where it differs from the body; null for a rindless cut. */
  rind: string | null;
  eyes: "none" | "tiny" | "small" | "large";
  veins: boolean;
  /** Fine white specks: the crunch in a long-aged cheese. */
  crystals: boolean;
  /** The granular, fracturing body of a grating cheese. */
  grain: boolean;
  /** Browned patches on a baked surface. */
  toasted: boolean;
  flecks: Fleck[];
  /** Stable per cheese: places the marks, never chooses them. */
  seed: number;
}

const IVORY = "#f5edd4";
const WHITE = "#faf6ea";
const ORANGE = "#f0a640";

const CHEDDAR_BY_AGE: Record<string, string> = {
  fresh: "#f3ad46",
  young: "#f1a841",
  medium: "#eea03a",
  aged: "#e89732",
  extra_aged: "#df8c2b",
};

const GOUDA_BY_AGE: Record<string, string> = {
  fresh: "#f1cf6c",
  young: "#f0cb62",
  medium: "#ecbb4c",
  aged: "#e0a235",
  extra_aged: "#d4912b",
};

const RIND = {
  natural: "#c2a25e",
  wax: "#a8402f",
  washed: "#d9964c",
  bloomy: "#fbf8ef",
  smoke: "#8f5f36",
  paprika: "#b8472c",
};

const FLECKS: Record<string, [string, FleckShape]> = {
  dill: ["#5d8a4a", "sliver"],
  chive: ["#4f8f45", "sliver"],
  basil: ["#3f6f3a", "dot"],
  leek: ["#8fae6a", "sliver"],
  jalapeno: ["#5c9a3d", "dot"],
  habanero: ["#e2632a", "dot"],
  chipotle: ["#8c3b24", "dot"],
  ghost_pepper: ["#c62f25", "dot"],
  tomato: ["#c9432e", "dot"],
  horseradish: ["#d9cfae", "sliver"],
  garlic: ["#d8c79a", "dot"],
  onion: ["#b99a7a", "sliver"],
  caraway: ["#6d4c2c", "seed"],
  cumin: ["#8a6534", "seed"],
  fenugreek: ["#a9812f", "seed"],
  peppercorn: ["#2e2a26", "dot"],
  truffle: ["#2f2a28", "dot"],
  morel: ["#6b4e36", "dot"],
  olive: ["#4c5a33", "dot"],
  bacon: ["#9c4a35", "sliver"],
  cranberry: ["#a8243c", "dot"],
  cherry: ["#7f1f33", "dot"],
  apple: ["#b7c26a", "dot"],
  mango: ["#f08a2c", "dot"],
  maple: ["#a86a2a", "sliver"],
  cinnamon: ["#8a5230", "sliver"],
  almond: ["#c9a06a", "seed"],
};

/** FNV-1a: a stable 32-bit seed from the cheese id. */
export function seedOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small, fast, and the same on every engine. */
export function rngOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

function formOf(c: Cheese, name: string): WedgeForm {
  if (c.family === "curds" || /\bcurds?\b/.test(name)) return "curds";
  if (c.family === "spreads_processed" && /spread|cold pack|dip|club/.test(name)) return "tub";
  if (/\bspread\b|cold pack/.test(name)) return "tub";
  if (/bread cheese|juusto/.test(name)) return "slab";
  if (c.family === "pasta_filata") {
    if (/string|stick|whip|twist|rope/.test(name)) return "sticks";
    if (/fresh mozzarella|burrata|bocconcini|ciliegine|pearl|ovolin/.test(name)) return "ball";
  }
  if (c.family === "fresh" || /ricotta|mascarpone|cream cheese|quark|chevre|fromage blanc/.test(name))
    return "mound";
  if (c.family === "bloomy" || c.rind === "bloomy") return "round";
  if (c.rind === "natural" || c.rind === "wax" || c.family === "alpine") return "wedge";
  return "block";
}

function pasteOf(c: Cheese, name: string): { paste: string; marble: string | null } {
  const white = /\bwhite\b|\bblanco\b/.test(name);
  const aged = c.age_band === "aged" || c.age_band === "extra_aged";
  switch (c.family) {
    case "cheddar":
      return { paste: white ? IVORY : (CHEDDAR_BY_AGE[c.age_band] ?? ORANGE), marble: null };
    case "colby_jack":
      if (/colby.?jack|co.?jack|marble/.test(name)) return { paste: IVORY, marble: ORANGE };
      if (/colby|longhorn/.test(name)) return { paste: white ? IVORY : ORANGE, marble: null };
      return { paste: IVORY, marble: null };
    case "alpine":
      return { paste: aged ? "#e6c873" : "#eed98f", marble: null };
    case "gouda_edam":
      return { paste: GOUDA_BY_AGE[c.age_band] ?? "#ecbb4c", marble: null };
    case "blue":
      return { paste: "#f3edd8", marble: null };
    case "bloomy":
      return { paste: "#f5e9bf", marble: null };
    case "washed_rind":
      return { paste: "#f0dc9a", marble: null };
    case "pasta_filata":
      return { paste: /provolone/.test(name) ? "#f1e3ae" : "#f8f2df", marble: null };
    case "italian_hard":
      return { paste: aged ? "#e2c672" : "#ebd48a", marble: null };
    case "fresh":
    case "brined":
    case "hispanic":
      return { paste: WHITE, marble: null };
    case "semi_soft_table":
      return { paste: "#f2e0a0", marble: null };
    case "curds":
      return { paste: white ? IVORY : "#f6c95c", marble: null };
    case "spreads_processed":
      return { paste: white ? IVORY : "#f0a848", marble: null };
    default:
      return { paste: "#f1e2ac", marble: null };
  }
}

function rindOf(c: Cheese, name: string): string | null {
  if (/enchilado/.test(name)) return RIND.paprika;
  if (c.rind === "wax") return /smoked/.test(name) ? RIND.smoke : RIND.wax;
  if (c.rind === "natural") return RIND.natural;
  if (c.rind === "washed") return RIND.washed;
  if (c.rind === "bloomy") return RIND.bloomy;
  if (/smoked/.test(name)) return RIND.smoke;
  if (/muenster/.test(name)) return "#e58e3a";
  return null;
}

function eyesOf(c: Cheese, name: string): WedgeSpec["eyes"] {
  if (/baby swiss|lacy|lace/.test(name)) return "small";
  if (c.family === "alpine" && /swiss|emmental/.test(name)) return "large";
  if (/\bswiss\b/.test(name) && c.family !== "spreads_processed") return "large";
  if (c.family === "alpine") return "small";
  if (/havarti|butterkase|tilsit/.test(name)) return "tiny";
  return "none";
}

export function wedgeSpec(c: Cheese): WedgeSpec {
  const name = fold(c.name);
  const form = formOf(c, name);
  const { paste, marble } = pasteOf(c, name);
  return {
    form,
    paste,
    marble,
    rind: form === "tub" || form === "curds" || form === "mound" ? null : rindOf(c, name),
    eyes: form === "wedge" || form === "block" ? eyesOf(c, name) : "none",
    veins: c.family === "blue",
    crystals: c.flavor.includes("crystalline"),
    grain: c.family === "italian_hard",
    toasted: form === "slab",
    flecks: c.add_ins
      .filter((a) => a in FLECKS)
      .map((a) => ({ term: a, color: FLECKS[a][0], shape: FLECKS[a][1] })),
    seed: seedOf(c.id),
  };
}

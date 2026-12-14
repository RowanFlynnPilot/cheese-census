// Mirrors SCHEMA.md. The cheese-facing types are declared now even though
// build/cheeses.json is still empty, so the reader layer drops in without a rewrite.

export interface Plant {
  datcp_id: string;
  address: string;
  city: string;
  county: string;
  /** "(715) 693-6662", optionally "… ext. 210"; null when DATCP lists none. */
  phone: string | null;
  operations: string[];
}

export interface Retail {
  store: boolean;
  mail_order: boolean;
  online: boolean;
}

export interface Editorial {
  summary: string | null;
  visit_notes: string | null;
  photo: string | null;
}

export interface Creamery {
  id: string;
  name: string;
  aka: string[];
  city: string;
  county: string | null;
  lat: number | null;
  lng: number | null;
  address: string;
  /** The business phone on the home plant's licence (often a head-office
   *  line), same shape as Plant.phone. */
  phone: string | null;
  website: string | null;
  retail: Retail;
  plants: Plant[];
  /** The plant the pin stands on and Contact describes (its datcp_id); null
   *  for a company with no licensed plant. */
  home_plant: string | null;
  dfw_company_id: number | null;
  founded: number | null;
  status: "active" | "closed";
  editorial: Editorial;
}

export interface SimilarRef {
  cheese_id: string;
  score: number;
}

export interface Cheese {
  id: string;
  name: string;
  creamery_id: string;
  family: string;
  milk: string[];
  texture: string;
  age_band: string;
  rind: string;
  /** The usual colour of the body (vocab.color); the drawings use it. */
  color: string;
  flavor: string[];
  add_ins: string[];
  raw_milk: boolean | null;
  trademarked: boolean;
  wisconsin_original: boolean;
  description: string | null;
  description_generated: boolean;
  image: string | null;
  similar: SimilarRef[];
}

export interface Certification {
  type: string;
  year: number | null;
}

export interface Person {
  id: string;
  name: string;
  creamery_ids: string[];
  certifications: Certification[];
  active: boolean;
}

export interface AwardEntry {
  cheese_name: string;
  maker: string;
  company: string;
  city: string;
}

export interface Award {
  id: string;
  contest: "wccc" | "uscc";
  year: number;
  class_number: number;
  class_name: string;
  placement: number;
  finalist: boolean;
  champion: boolean;
  score: number | null;
  entry: AwardEntry;
  creamery_id: string | null;
  cheese_id: string | null;
}

export interface Highlight {
  cheese_id: string;
  type: "editorial" | "sponsored";
  label: string;
  sponsor: string | null;
  starts: string;
  ends: string;
}

/** Feature-level sponsorship: a highlight plugs a cheese, a sponsor entry buys
 *  a surface ("Board Builder presented by …"). Placement names the surface. */
export interface Sponsor {
  id: string;
  name: string;
  placement: string;
  label: string;
  url: string | null;
  starts: string;
  ends: string;
}

/** A featured cheese board — a reader's (or the cheese desk's) picks, curated
 *  into the gallery by email submission. The board is its cheese ids; the photo
 *  is a locally hosted asset and optional. */
export interface FeaturedBoard {
  id: string;
  title: string;
  credit: string;
  source: "editorial" | "reader";
  cheese_ids: string[];
  image: string | null;
  added: string;
}

/** "This week's three": a local business's three recommended cheeses (the
 *  weekly sponsored slot) or the cheese desk's (an unsold week). */
export interface WeeklyTrio {
  id: string;
  source: "editorial" | "sponsored";
  name: string;
  url: string | null;
  picks: { cheese_id: string; note: string | null }[];
  starts: string;
  ends: string;
}

export interface Dataset {
  creameries: Creamery[];
  cheeses: Cheese[];
  people: Person[];
  awards: Award[];
  highlights: Highlight[];
  sponsors: Sponsor[];
  boards: FeaturedBoard[];
  picks: WeeklyTrio[];
}

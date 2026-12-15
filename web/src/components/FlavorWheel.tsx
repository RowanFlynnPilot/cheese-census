import { memo } from "react";
import { FLAVOR_GROUP } from "../data";

/** The flavor fingerprint: the closed 22-term vocabulary laid round a dial in
 *  its six palette families, one petal per note the record carries. The tags
 *  are present-or-absent, so every petal is the same length — the shape is
 *  which notes, never how much. With `against` (the cheese the reader has
 *  open) it becomes a comparison: a solid petal is a note both share, an
 *  outlined petal is new in this one, a short grey stub is a note only the
 *  open cheese has. Absent notes keep a pale track, so the dial stays a dial. Decorative: the same facts are in the text beside it. */

const ORDER = [
  "buttery", "creamy", "milky", "mild",
  "sweet", "caramel", "fruity",
  "nutty", "toasty", "crystalline",
  "grassy", "earthy", "mushroomy",
  "tangy", "sharp", "salty", "briny",
  "savory", "smoky", "peppery", "pungent", "funky",
];

const FILL: Record<string, string> = {
  dairy: "#cdb96f",
  sweet: "#de9258",
  toast: "#b08840",
  green: "#86a05a",
  acid: "#3a867c",
  bold: "#ad5237",
};

const STEP = (Math.PI * 2) / ORDER.length;
const GAP = 0.05;

function petal(i: number, r0: number, r1: number): string {
  const a0 = i * STEP - Math.PI / 2 + GAP;
  const a1 = (i + 1) * STEP - Math.PI / 2 - GAP;
  const p = (r: number, a: number) =>
    `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`;
  return `M${p(r0, a0)}L${p(r1, a0)}A${r1} ${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`;
}

interface Props {
  flavor: string[];
  against?: string[];
  className?: string;
}

function FlavorWheel({ flavor, against, className }: Props) {
  const has = new Set(flavor);
  const base = against ? new Set(against) : null;
  return (
    <svg
      className={`flavor-wheel${className ? ` ${className}` : ""}`}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
    >
      {ORDER.map((term, i) => {
        const color = FILL[FLAVOR_GROUP[term]] ?? "#7f8a86";
        if (has.has(term)) {
          const shared = !base || base.has(term);
          return shared ? (
            <path
              key={term}
              d={petal(i, 15, 47)}
              fill={color}
              stroke={EDGE}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
          ) : (
            <g key={term}>
              <path
                d={petal(i, 16.5, 45.5)}
                fill="#fff"
                stroke={color}
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path d={petal(i, 15, 47)} fill="none" stroke={EDGE} strokeWidth="1.3" strokeLinejoin="round" />
            </g>
          );
        }
        return (
          <g key={term}>
            <path d={petal(i, 15, 47)} fill="#e6dfcf" />
            {base?.has(term) && <path d={petal(i, 15, 31)} fill="#5b6663" />}
          </g>
        );
      })}
    </svg>
  );
}

/** The pale petal colours do not reach 3:1 against the empty track, so a
 *  petal that is present carries an ink edge; an absent one has none. */
const EDGE = "#1d2321";

export default memo(FlavorWheel);

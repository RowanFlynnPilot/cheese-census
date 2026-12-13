import type { Ref } from "react";
import type { Cheese } from "../types";
import { wedgeArt } from "./Wedge";

/** The reader's board, drawn: a walnut paddle with each pick's census drawing
 *  set on it and a dashed place for every pick still to come. Everything is
 *  painted with attributes, never CSS, so the same element serialises into
 *  the share image (boardImage.ts) exactly as it looks here. Decorative: the
 *  tray beneath it carries the names and the controls. */

export const BOARD_W = 640;
export const BOARD_H = 330;

/** Where each cheese sits, by board size: centre x, centre y, width, tilt. */
const SPOTS: Record<number, [number, number, number, number][]> = {
  3: [
    [128, 172, 168, -5],
    [284, 152, 176, 3],
    [440, 176, 168, -2],
  ],
  5: [
    [112, 116, 136, -6],
    [274, 104, 140, 2],
    [436, 118, 136, 5],
    [190, 226, 140, 3],
    [366, 230, 140, -4],
  ],
  7: [
    [92, 112, 116, -6],
    [220, 98, 118, 3],
    [348, 100, 118, -3],
    [474, 114, 116, 6],
    [150, 224, 120, 4],
    [286, 232, 122, -2],
    [422, 226, 120, 3],
  ],
};

const GRAIN = [
  "M40 78C150 66 300 88 520 72",
  "M34 122C170 112 330 134 528 118",
  "M34 168C190 156 350 180 612 162",
  "M34 214C160 204 340 224 528 210",
  "M40 258C170 248 320 268 520 254",
];

interface Props {
  picks: Cheese[];
  size: number;
  svgRef?: Ref<SVGSVGElement>;
}

export default function BoardArt({ picks, size, svgRef }: Props) {
  const spots = SPOTS[size] ?? SPOTS[3];
  return (
    <svg
      ref={svgRef}
      className="board-art"
      viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
      aria-hidden="true"
      focusable="false"
    >
      <g fill="#1d2321" opacity="0.13">
        <rect x="18" y="36" width="528" height="276" rx="30" />
        <rect x="520" y="135" width="106" height="78" rx="32" />
      </g>
      <g fill="#8a5f3c">
        <rect x="16" y="26" width="528" height="276" rx="30" />
        <rect x="518" y="125" width="106" height="78" rx="32" />
      </g>
      <g fill="none" stroke="#75502f" strokeWidth="1.3" strokeLinecap="round" opacity="0.55">
        {GRAIN.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <rect
        x="21"
        y="31"
        width="518"
        height="266"
        rx="26"
        fill="none"
        stroke="#a9794b"
        strokeWidth="1.6"
        opacity="0.7"
      />
      <circle cx="594" cy="164" r="13" fill="#5f3f25" />
      <circle cx="594" cy="165.5" r="11" fill="#f6f2e9" />
      {spots.map(([cx, cy, w, tilt], i) => {
        const cheese = picks[i];
        const h = (w * 2) / 3;
        if (!cheese)
          return (
            <ellipse
              key={`e${i}`}
              cx={cx}
              cy={cy + 4}
              rx={w * 0.36}
              ry={w * 0.2}
              fill="none"
              stroke="#ecdcc0"
              strokeWidth="1.6"
              strokeDasharray="5 6"
              opacity="0.6"
            />
          );
        return (
          <g key={cheese.id} transform={`rotate(${tilt} ${cx} ${cy})`}>
            <svg
              x={cx - w / 2}
              y={cy - h / 2}
              width={w}
              height={h}
              viewBox="0 0 120 80"
              overflow="visible"
            >
              {wedgeArt(cheese)}
            </svg>
          </g>
        );
      })}
    </svg>
  );
}

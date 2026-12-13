import { memo, useMemo, type ReactNode } from "react";
import type { Cheese } from "../types";
import { rngOf, wedgeSpec, type WedgeSpec } from "../wedge";

/** The drawn cheese: a diagram of the census record (see wedge.ts), not a
 *  photograph and never presented as one. Decorative to assistive tech —
 *  every fact it shows is already in the text beside it. Flat faces, one
 *  light from the upper left, no gradients, no clip paths (so no ids, and a
 *  thousand of them on one page stay cheap). */

type P = [number, number];
type Quad = [P, P, P, P]; // u0v0, u1v0, u1v1, u0v1
type Sampler = (u: number, v: number) => P;

const quad =
  (q: Quad): Sampler =>
  (u, v) => {
    const top: P = [q[0][0] + (q[1][0] - q[0][0]) * u, q[0][1] + (q[1][1] - q[0][1]) * u];
    const bot: P = [q[3][0] + (q[2][0] - q[3][0]) * u, q[3][1] + (q[2][1] - q[3][1]) * u];
    return [top[0] + (bot[0] - top[0]) * v, top[1] + (bot[1] - top[1]) * v];
  };

/** An ellipse sampled evenly by area; (u, v) in 0..1 like a quad. */
const disc =
  (cx: number, cy: number, rx: number, ry: number): Sampler =>
  (u, v) => {
    const r = Math.sqrt(u) * 0.86;
    const a = v * Math.PI * 2;
    return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
  };

const pts = (...p: P[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

function mix(a: string, b: string, t: number): string {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const lighten = (c: string, t = 0.32) => mix(c, "#fffdf6", t);
const shade = (c: string, t = 0.2) => mix(c, "#6b4a1e", t);
const ink = (c: string) => mix(c, "#4a3414", 0.62);

/** Everything drawn INSIDE a face: the marks that are fields of the record.
 *  `amount` scales the counts for a small or foreshortened face. */
function marks(
  s: WedgeSpec,
  at: Sampler,
  rng: () => number,
  key: string,
  amount = 1,
  flat = 1,
): ReactNode[] {
  const out: ReactNode[] = [];
  const u = () => 0.12 + rng() * 0.76;
  const n = (k: number) => Math.max(1, Math.round(k * amount));

  if (s.marble) {
    for (let i = 0; i < n(6); i++) {
      const [x, y] = at(0.14 + rng() * 0.72, 0.2 + rng() * 0.6);
      out.push(
        <ellipse
          key={`${key}m${i}`}
          cx={x}
          cy={y}
          rx={5 + rng() * 5}
          ry={(2.4 + rng() * 2.2) * flat}
          fill={s.marble}
          transform={`rotate(${Math.round(rng() * 50 - 25)} ${x.toFixed(1)} ${y.toFixed(1)})`}
        />,
      );
    }
  }
  if (s.eyes !== "none") {
    const [count, lo, hi] =
      s.eyes === "large" ? [5, 2.6, 4.6] : s.eyes === "small" ? [7, 1.3, 2.4] : [9, 0.6, 1.1];
    const fill = shade(s.paste, 0.3);
    for (let i = 0; i < n(count); i++) {
      const r = lo + rng() * (hi - lo);
      const [x, y] = at(0.16 + rng() * 0.68, 0.24 + rng() * 0.52);
      out.push(<ellipse key={`${key}e${i}`} cx={x} cy={y} rx={r} ry={r * 0.86 * flat} fill={fill} />);
    }
  }
  if (s.veins) {
    for (let i = 0; i < n(11); i++) {
      const [x, y] = at(u(), u());
      const dx = 2 + rng() * 4;
      const dy = (rng() * 6 - 3) * flat;
      out.push(
        <path
          key={`${key}v${i}`}
          d={`M${x.toFixed(1)} ${y.toFixed(1)}q${(dx / 2).toFixed(1)} ${(-dy).toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}`}
          stroke="#4d7f86"
          strokeWidth={1.2 + rng() * 1.1}
          strokeLinecap="round"
          fill="none"
        />,
      );
    }
    for (let i = 0; i < n(12); i++) {
      const [x, y] = at(u(), u());
      out.push(<circle key={`${key}vd${i}`} cx={x} cy={y} r={0.6 + rng() * 0.9} fill="#3f6f78" />);
    }
  }
  if (s.grain) {
    const [x, y] = at(0.2 + rng() * 0.2, 0.3 + rng() * 0.3);
    out.push(
      <path
        key={`${key}g`}
        d={`M${x.toFixed(1)} ${y.toFixed(1)}l6 ${(2 * flat).toFixed(1)} 4 ${(-2.5 * flat).toFixed(1)} 7 ${(3 * flat).toFixed(1)} 5 ${(-1.5 * flat).toFixed(1)}`}
        stroke={shade(s.paste, 0.34)}
        strokeWidth="0.7"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />,
    );
  }
  if (s.crystals) {
    for (let i = 0; i < n(9); i++) {
      const [x, y] = at(u(), u());
      out.push(<circle key={`${key}c${i}`} cx={x} cy={y} r="0.6" fill="#fffdf6" />);
    }
  }
  if (s.toasted) {
    for (let i = 0; i < n(7); i++) {
      const [x, y] = at(u(), u());
      out.push(
        <ellipse
          key={`${key}t${i}`}
          cx={x}
          cy={y}
          rx={2.5 + rng() * 4}
          ry={(1.4 + rng() * 1.6) * flat}
          fill="#b06a2c"
          opacity={0.55 + rng() * 0.35}
        />,
      );
    }
  }
  const per = Math.max(3, Math.round((9 / Math.max(1, s.flecks.length)) * amount));
  s.flecks.forEach((f, fi) => {
    for (let i = 0; i < per; i++) {
      const [x, y] = at(u(), u());
      const k = `${key}f${fi}-${i}`;
      const rot = `rotate(${Math.round(rng() * 180)} ${x.toFixed(1)} ${y.toFixed(1)})`;
      if (f.shape === "sliver")
        out.push(
          <path
            key={k}
            d={`M${(x - 1.7).toFixed(1)} ${y.toFixed(1)}h3.4`}
            stroke={f.color}
            strokeWidth="1.1"
            strokeLinecap="round"
            transform={rot}
          />,
        );
      else if (f.shape === "seed")
        out.push(<ellipse key={k} cx={x} cy={y} rx="1.7" ry="0.7" fill={f.color} transform={rot} />);
      else out.push(<circle key={k} cx={x} cy={y} r={0.9 + rng() * 0.7} fill={f.color} />);
    }
  });
  return out;
}

function draw(s: WedgeSpec): ReactNode {
  const rng = rngOf(s.seed);
  const line = ink(s.rind ?? s.paste);
  const stroke = { stroke: line, strokeWidth: 0.9, strokeLinejoin: "round" as const };
  const light = lighten(s.paste);
  const dark = shade(s.paste);
  const shadow = (cx: number, cy: number, rx: number) => (
    <ellipse cx={cx} cy={cy} rx={rx} ry="4.5" fill="#1d2321" opacity="0.09" />
  );

  switch (s.form) {
    case "wedge": {
      // The point toward the reader's left, the rind curving away at the back.
      const cut: Quad = [[12, 46], [108, 36], [108, 62], [12, 72]];
      const face = quad(cut);
      const top: Quad = [[12, 46], [82, 16], [108, 36], [12, 46]];
      const rind = s.rind;
      return (
        <>
          {shadow(62, 71, 52)}
          <path
            d="M12 46 82 16Q104 18 108 36Z"
            fill={rind ? lighten(rind, 0.14) : light}
            {...stroke}
          />
          <polygon points={pts(...cut)} fill={rind ? shade(rind, 0.12) : s.paste} {...stroke} />
          {rind && (
            <polygon
              points={pts(face(0.012, 0.11), face(0.958, 0.11), face(0.958, 0.89), face(0.012, 0.89))}
              fill={s.paste}
            />
          )}
          {marks(s, face, rng, "c")}
          {!rind && marks(s, quad(top), rng, "t", 0.45, 0.6)}
        </>
      );
    }
    case "block":
    case "slab": {
      const h = s.form === "slab" ? 11 : 27;
      const y = s.form === "slab" ? 52 : 40;
      const front: Quad = [[14, y], [80, y], [80, y + h], [14, y + h]];
      const top: Quad = [[14, y], [80, y], [106, y - 17], [40, y - 17]];
      const side: Quad = [[80, y], [106, y - 17], [106, y - 17 + h], [80, y + h]];
      const face = quad(front);
      const rind = s.rind;
      return (
        <>
          {shadow(62, y + h + 2, 50)}
          <polygon points={pts(top[0], top[1], top[2], top[3])} fill={rind ? lighten(rind, 0.14) : light} {...stroke} />
          <polygon points={pts(...side)} fill={rind ? shade(rind, 0.2) : dark} {...stroke} />
          <polygon points={pts(...front)} fill={rind ? shade(rind, 0.06) : s.paste} {...stroke} />
          {rind && (
            <polygon
              points={pts(face(0.05, 0.11), face(0.95, 0.11), face(0.95, 0.89), face(0.05, 0.89))}
              fill={s.paste}
            />
          )}
          {s.form === "block" && marks({ ...s, toasted: false }, face, rng, "c")}
          {!rind && marks(s, quad(top), rng, "t", 0.6, 0.55)}
          {rind && s.toasted && marks({ ...s, flecks: [] }, quad(top), rng, "t", 1, 0.55)}
        </>
      );
    }
    case "round": {
      const skin = s.rind ?? light;
      return (
        <>
          {shadow(60, 68, 46)}
          <path d="M20 38v16a40 14 0 0 0 80 0V38Z" fill={shade(skin, 0.1)} {...stroke} />
          <ellipse cx="60" cy="38" rx="40" ry="14" fill={skin} {...stroke} />
          <ellipse cx="52" cy="35" rx="22" ry="6" fill="#ffffff" opacity="0.55" />
        </>
      );
    }
    case "ball":
      return (
        <>
          {shadow(62, 70, 46)}
          <ellipse cx="90" cy="55" rx="15" ry="13.5" fill={shade(s.paste, 0.06)} {...stroke} />
          <ellipse cx="50" cy="45" rx="31" ry="26" fill={s.paste} {...stroke} />
          <ellipse cx="40" cy="33" rx="11" ry="6" fill="#ffffff" opacity="0.7" transform="rotate(-24 40 33)" />
          {marks(s, disc(50, 47, 26, 20), rng, "c")}
        </>
      );
    case "mound":
      return (
        <>
          {shadow(60, 68, 46)}
          <path
            d="M18 66C12 52 24 40 39 41 43 28 64 24 74 34 90 30 105 44 101 59 100 64 96 66 92 66Z"
            fill={s.paste}
            {...stroke}
          />
          <path
            d="M39 41c4 1 7 4 8 8M74 34c-5 2-8 6-8 11M30 56c5-3 11-2 14 2M78 52c5-2 10 0 12 4"
            stroke={shade(s.paste, 0.22)}
            strokeWidth="0.9"
            strokeLinecap="round"
            fill="none"
          />
          {marks(s, disc(60, 50, 32, 13), rng, "c")}
        </>
      );
    case "curds": {
      const spots: P[] = [[40, 36], [66, 32], [89, 42], [27, 53], [54, 52], [80, 58]];
      return (
        <>
          {shadow(58, 70, 48)}
          {spots.map(([x, y], i) => {
            const rx = 13 + rng() * 3.5;
            const ry = 9 + rng() * 2.5;
            const rot = Math.round(rng() * 40 - 20);
            return (
              <g key={i} transform={`rotate(${rot} ${x} ${y})`}>
                <rect
                  x={x - rx}
                  y={y - ry}
                  width={rx * 2}
                  height={ry * 2}
                  rx={ry * 0.8}
                  fill={i % 2 ? s.paste : lighten(s.paste, 0.2)}
                  {...stroke}
                />
                {s.flecks.length > 0 &&
                  marks({ ...s, marble: null }, disc(x, y, rx, ry), rng, `c${i}`, 0.34)}
              </g>
            );
          })}
        </>
      );
    }
    case "tub":
      return (
        <>
          {shadow(60, 73, 42)}
          <polygon points="24,44 96,44 90,72 30,72" fill="#f4efe3" stroke="#8d8574" strokeWidth="0.9" strokeLinejoin="round" />
          <ellipse cx="60" cy="44" rx="36" ry="8" fill="#e7e0d0" stroke="#8d8574" strokeWidth="0.9" />
          <path d="M31 43C33 27 50 21 60 28 70 20 87 27 89 43 80 49 40 49 31 43Z" fill={s.paste} {...stroke} />
          <path
            d="M42 38c4-8 12-9 17-4M62 33c6-4 13-1 15 5"
            stroke={lighten(s.paste, 0.5)}
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
          {marks(s, disc(60, 37, 25, 8), rng, "c")}
        </>
      );
    case "sticks":
      return (
        <>
          {shadow(60, 70, 48)}
          {[[16, 26], [24, 40], [13, 54]].map(([x, y], i) => (
            <g key={i} transform={`rotate(-7 ${x} ${y})`}>
              <rect x={x} y={y} width="84" height="11.5" rx="5.75" fill={i === 1 ? lighten(s.paste, 0.3) : s.paste} {...stroke} />
              <path
                d={`M${x + 8} ${y + 4}h54M${x + 14} ${y + 7.6}h60`}
                stroke={shade(s.paste, 0.18)}
                strokeWidth="0.6"
                strokeLinecap="round"
              />
            </g>
          ))}
        </>
      );
  }
}

interface Props {
  cheese: Cheese;
  className?: string;
}

function Wedge({ cheese, className }: Props) {
  const art = useMemo(() => draw(wedgeSpec(cheese)), [cheese]);
  return (
    <svg
      className={`wedge${className ? ` ${className}` : ""}`}
      viewBox="0 0 120 80"
      aria-hidden="true"
      focusable="false"
    >
      {art}
    </svg>
  );
}

export default memo(Wedge);

/** The same drawing as bare SVG content, for a parent <svg> to place (the
 *  drawn board sets each cheese inside a nested 120×80 viewBox). */
export function wedgeArt(cheese: Cheese): ReactNode {
  return draw(wedgeSpec(cheese));
}

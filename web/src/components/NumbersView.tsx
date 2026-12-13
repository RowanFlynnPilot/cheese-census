import { useMemo } from "react";
import type { Award, Cheese, Creamery, Person } from "../types";
import { chipLabel, familyLabel } from "../data";
import { wedgeSpec } from "../wedge";
import FamilyIcon from "./FamilyIcon";

/** The census by the numbers: one page of counts, every one taken from the
 *  tables the other views already show, and every mark a door into them (a
 *  family opens the catalog on that family, a county opens the map on it).
 *  Counting only — nothing here is scored, estimated or ranked by opinion.
 *  One series per chart, in the house teal; the square for each cheese wears
 *  the body colour its drawing does, and its row is named, so colour never
 *  carries identity alone. */

interface Props {
  creameries: Creamery[];
  cheeses: Cheese[];
  awards: Award[];
  people: Person[];
  onFamily: (family: string) => void;
  onFlavor: (term: string) => void;
  onCounty: (county: string) => void;
  onCreamery: (id: string) => void;
  onOriginals: () => void;
}

const fmt = (n: number) => n.toLocaleString("en-US");

function tally<T>(items: T[], key: (item: T) => string | null | undefined) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

interface BarsProps {
  rows: { key: string; label: string; value: number; hint: string }[];
  onPick: (key: string) => void;
}

function Bars({ rows, onPick }: BarsProps) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="nb-bars">
      {rows.map((r) => (
        <li key={r.key}>
          <button type="button" className="nb-bar" onClick={() => onPick(r.key)} title={r.hint}>
            <span className="nb-bar-label">{r.label}</span>
            <span className="nb-bar-track">
              <span className="nb-bar-fill" style={{ width: `${(r.value / max) * 100}%` }} />
            </span>
            <span className="nb-bar-value">{fmt(r.value)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export default function NumbersView({
  creameries,
  cheeses,
  awards,
  people,
  onFamily,
  onFlavor,
  onCounty,
  onCreamery,
  onOriginals,
}: Props) {
  const n = useMemo(() => {
    const byId = new Map(creameries.map((c) => [c.id, c]));
    const families = tally(cheeses, (c) => c.family).map(([family, count]) => ({
      family,
      count,
      squares: cheeses
        .filter((c) => c.family === family)
        .map((c) => {
          const s = wedgeSpec(c);
          return { id: c.id, paste: s.paste, fleck: s.flecks[0]?.color ?? s.marble ?? null };
        })
        // Plain first, then flavoured, so each row reads as a block with a
        // speckled tail — the share of a family that carries an add-in.
        .sort((a, b) => Number(!!a.fleck) - Number(!!b.fleck) || a.paste.localeCompare(b.paste)),
    }));
    const flavors = tally(
      cheeses.flatMap((c) => c.flavor),
      (f) => f,
    );
    const counties = tally(creameries, (c) => c.county).slice(0, 12);
    const winners = tally(
      awards.filter((a) => a.creamery_id && byId.has(a.creamery_id)),
      (a) => a.creamery_id,
    ).slice(0, 10);
    return {
      byId,
      families,
      flavors,
      counties,
      winners,
      countyCount: new Set(creameries.map((c) => c.county).filter(Boolean)).size,
      otherMilk: cheeses.filter((c) => c.milk.some((m) => m !== "cow")).length,
      raw: cheeses.filter((c) => c.raw_milk).length,
      originals: cheeses.filter((c) => c.wisconsin_original).length,
      flavoured: cheeses.filter((c) => c.add_ins.length > 0).length,
      curdMakers: new Set(cheeses.filter((c) => c.family === "curds").map((c) => c.creamery_id)).size,
      masters: people.filter((p) => p.active).length,
    };
  }, [creameries, cheeses, awards, people]);

  return (
    <div className="numbers-scroll">
      <div className="numbers-inner">
        <header className="nb-hero">
          <p className="kicker">By the numbers</p>
          <h2>
            <span className="nb-big">{fmt(cheeses.length)}</span> cheeses from{" "}
            <span className="nb-big">{creameries.length}</span> creameries in{" "}
            <span className="nb-big">{n.countyCount}</span> Wisconsin counties.
          </h2>
          <p className="nb-lede">
            Every figure on this page is a count of the census as it stands, and every bar and
            square opens the records behind it.
          </p>
        </header>

        <section aria-labelledby="nb-every">
          <h3 id="nb-every">Every cheese in the census</h3>
          <p className="nb-note">
            One square per cheese, in the colour of its body. A dot marks a cheese made with an
            add-in or marbled with a second colour.
          </p>
          <ul className="nb-units">
            {n.families.map(({ family, count, squares }) => {
              const cols = 40;
              const rows = Math.ceil(squares.length / cols);
              return (
                <li key={family}>
                  <button type="button" className="nb-unit" onClick={() => onFamily(family)}>
                    <span className="nb-unit-head">
                      <FamilyIcon family={family} />
                      <span className="nb-unit-name">{familyLabel(family)}</span>
                      <span className="nb-unit-count">{fmt(count)}</span>
                    </span>
                    <svg
                      className="nb-unit-grid"
                      viewBox={`0 0 ${cols * 10} ${rows * 10}`}
                      style={{ aspectRatio: `${cols} / ${rows}` }}
                      aria-hidden="true"
                    >
                      {squares.map((s, i) => {
                        const x = (i % cols) * 10;
                        const y = Math.floor(i / cols) * 10;
                        return (
                          <g key={s.id}>
                            <rect
                              x={x + 0.9}
                              y={y + 0.9}
                              width="8.2"
                              height="8.2"
                              rx="1.4"
                              fill={s.paste}
                              stroke="#8d7a4f"
                              strokeWidth="0.5"
                            />
                            {s.fleck && <circle cx={x + 5} cy={y + 5} r="1.6" fill={s.fleck} />}
                          </g>
                        );
                      })}
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="nb-tiles" aria-label="Counts across the catalog">
          <div className="nb-tile">
            <b>{fmt(n.flavoured)}</b>
            <span>made with an add-in, from dill to ghost pepper</span>
          </div>
          <div className="nb-tile">
            <b>{fmt(n.otherMilk)}</b>
            <span>made with goat, sheep or mixed milk</span>
          </div>
          <div className="nb-tile">
            <b>{fmt(n.raw)}</b>
            <span>recorded as raw-milk cheeses</span>
          </div>
          <div className="nb-tile">
            <b>{fmt(n.curdMakers)}</b>
            <span>creameries making curds</span>
          </div>
          <div className="nb-tile">
            <b>{fmt(n.masters)}</b>
            <span>active Master Cheesemakers on the roll</span>
          </div>
          <button type="button" className="nb-tile is-door" onClick={onOriginals}>
            <b>{fmt(n.originals)}</b>
            <span>Wisconsin originals, invented here. See them →</span>
          </button>
        </section>

        <div className="nb-pair">
          <section aria-labelledby="nb-flavor">
            <h3 id="nb-flavor">How Wisconsin cheese tastes</h3>
            <p className="nb-note">Cheeses carrying each flavor note. A cheese carries two to six.</p>
            <Bars
              rows={n.flavors.map(([term, value]) => ({
                key: term,
                label: chipLabel(term),
                value,
                hint: `Every cheese tagged ${term.replace(/_/g, " ")}`,
              }))}
              onPick={onFlavor}
            />
          </section>

          <div>
            <section aria-labelledby="nb-where">
              <h3 id="nb-where">Where it is made</h3>
              <p className="nb-note">
                Creameries by county, the twelve with the most of the {n.countyCount}.
              </p>
              <Bars
                rows={n.counties.map(([county, value]) => ({
                  key: county,
                  label: county,
                  value,
                  hint: `Show ${county} County on the map`,
                }))}
                onPick={onCounty}
              />
            </section>

            <section aria-labelledby="nb-wins">
              <h3 id="nb-wins">Who wins</h3>
              <p className="nb-note">
                Contest awards on record, of {fmt(awards.length)}: the 2025 U.S. and 2026 World
                championships.
              </p>
              <Bars
                rows={n.winners.map(([id, value]) => ({
                  key: id,
                  label: n.byId.get(id)?.name ?? id,
                  value,
                  hint: "Open this creamery on the map",
                }))}
                onPick={onCreamery}
              />
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

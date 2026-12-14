import { useEffect, useRef } from "react";
import type { Cheese, Creamery, WeeklyTrio } from "../types";
import { safeHref } from "../data";
import { COUNTING, countTrio, sponsorHref } from "../count";
import Wedge from "./Wedge";

/** "This week's three": three cheeses recommended by a local business (the
 *  weekly sponsored slot) or, on an unsold week, by the cheese desk. The two
 *  must never look alike — a sold week wears the sponsored visual language
 *  and says "Sponsored" before anything else. */
export default function TrioCard({
  trio,
  cheeses,
  creameriesById,
  onOpen,
  onUse,
  useLabel,
  placement,
}: {
  trio: WeeklyTrio;
  /** The three picks, resolved, in the picker's order. */
  cheeses: Cheese[];
  creameriesById: Map<string, Creamery>;
  onOpen: (id: string) => void;
  /** Seed the Board Builder with the three. */
  onUse: () => void;
  useLabel: string;
  /** Where the card sits, for the click counts (count.ts). */
  placement: "catalog" | "board";
}) {
  const sponsored = trio.source === "sponsored";
  const safe = safeHref(trio.url);
  const href = safe ? sponsorHref(safe) : null;
  // "Seen" means at least half the card was on screen, not merely rendered.
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = card.current;
    if (!COUNTING || !el) return;
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          countTrio(trio.id, "seen", placement);
          watch.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, [trio.id, placement]);
  const notes = new Map(trio.picks.map((p) => [p.cheese_id, p.note]));
  return (
    <section
      ref={card}
      className={`highlight trio${sponsored ? " sponsored" : ""}`}
      aria-label={
        sponsored
          ? `Sponsored: this week's three cheeses, picked by ${trio.name}`
          : "This week's three cheeses, from the cheese desk"
      }
    >
      <span className="kicker">{sponsored ? "Sponsored" : "From the cheese desk"}</span>
      <h3 className="trio-title">
        This week&rsquo;s three
        {sponsored && (
          <span className="trio-by">
            {" "}
            picked by{" "}
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer sponsored"
                onClick={() => countTrio(trio.id, "link")}
              >
                {trio.name}
              </a>
            ) : (
              trio.name
            )}
          </span>
        )}
      </h3>
      <ol className="trio-picks">
        {cheeses.map((cheese) => {
          const maker = creameriesById.get(cheese.creamery_id);
          const note = notes.get(cheese.id);
          return (
            <li key={cheese.id}>
              <button
                type="button"
                className="trio-pick"
                onClick={() => {
                  countTrio(trio.id, "pick", cheese.id);
                  onOpen(cheese.id);
                }}
                data-chid={cheese.id}
              >
                <Wedge cheese={cheese} className="trio-wedge" />
                <span className="trio-text">
                  <span className="trio-name">{cheese.name}</span>
                  {maker && <span className="trio-maker">{maker.name}</span>}
                </span>
              </button>
              {note && (
                <span className="trio-note">
                  &ldquo;{note}&rdquo;
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="trio-use"
        onClick={() => {
          countTrio(trio.id, "board", placement);
          onUse();
        }}
      >
        {useLabel}
      </button>
    </section>
  );
}

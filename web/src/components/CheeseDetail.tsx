import { useEffect, useRef, useState } from "react";
import type { Award, Cheese, Creamery, Highlight } from "../types";
import {
  AGE_LABEL,
  CONTEST,
  MILK_LABEL,
  PLACEMENT,
  RIND_LABEL,
  TEXTURE_LABEL,
  chipLabel,
  familyLabel,
  flavorClass,
  COLOR_LABEL,
  labelize,
} from "../data";
import DraftPhoto from "./DraftPhoto";
import FamilyIcon from "./FamilyIcon";
import FlavorIcon from "./FlavorIcon";
import FlavorWheel from "./FlavorWheel";
import HeartButton from "./HeartButton";
import Wedge from "./Wedge";
import LogoMark from "./LogoMark";
import { currentShareUrl, hasShareSheet, shareLink } from "../share";

interface Props {
  cheese: Cheese;
  creamery: Creamery | undefined;
  awards: Award[];
  /** Already resolved and filtered to browsable (active-creamery) cheeses. */
  similar: { cheese: Cheese; creamery: Creamery | undefined; score: number }[];
  highlight: Highlight | null;
  hearted: boolean;
  onToggleHeart: () => void;
  /** Whether this cheese sits on the reader's board, and whether the board has room. */
  onBoard: boolean;
  boardFull: boolean;
  onToggleBoard: () => void;
  /** Where the mobile back bar returns to — the catalog or the board. */
  backLabel: string;
  /** How many of this creamery's cheeses are in the catalog. */
  makerCount: number;
  /** "12 / 1069" within the filtered list, or null when not in the current view. */
  position: string | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onOpenCheese: (id: string) => void;
  onOpenCreamery: (id: string) => void;
  onBrowseMaker: (id: string) => void;
  /** A flavor or add-in chip answers "what else tastes like this?" statewide. */
  onSearchTerm: (term: string) => void;
  /** Dev-only draft overlay (photo + maker's blurb pending permission);
   *  null in production. */
  imageUrl: string | null;
  blurb: string | null;
  /** The maker's brand mark (draft overlay); null in production. */
  logoUrl: string | null;
}

/** What a similar cheese shares with this one, adds and goes without, in words —
 *  the dial beside it says the same thing in shape. */
function notesLine(mine: string[], theirs: string[]): string {
  const shared = theirs.filter((f) => mine.includes(f));
  const added = theirs.filter((f) => !mine.includes(f));
  const parts: string[] = [];
  if (shared.length) parts.push(`shares ${shared.map(labelize).join(", ")}`);
  if (added.length) parts.push(`adds ${added.map(labelize).join(", ")}`);
  const lacks = mine.filter((f) => !theirs.includes(f));
  if (lacks.length) parts.push(`without ${lacks.map(labelize).join(", ")}`);
  return parts.join(" · ");
}

export default function CheeseDetail({
  cheese,
  creamery,
  awards,
  similar,
  highlight,
  hearted,
  onToggleHeart,
  onBoard,
  boardFull,
  onToggleBoard,
  backLabel,
  makerCount,
  position,
  onClose,
  onPrev,
  onNext,
  onOpenCheese,
  onOpenCreamery,
  onBrowseMaker,
  onSearchTerm,
  imageUrl,
  blurb,
  logoUrl,
}: Props) {
  const panel = useRef<HTMLElement>(null);
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollTo(0, 0);
    setCopied("idle");
  }, [cheese.id]);

  // The address bar already carries this cheese's deep link; hand it on through
  // the phone's share sheet where there is one, the clipboard otherwise.
  async function copyLink() {
    const result = await shareLink(currentShareUrl(), `${cheese.name} — The Cheese Census`);
    if (result === "shared" || result === "dismissed") return;
    setCopied(result === "copied" ? "done" : "failed");
    window.setTimeout(() => setCopied("idle"), 1800);
  }
  const sheet = hasShareSheet();

  const milkLine =
    cheese.milk.map((m) => MILK_LABEL[m] ?? m).join(" & ") +
    (cheese.raw_milk ? " · raw" : "");

  return (
    <aside className="detail" ref={panel} tabIndex={-1} aria-labelledby="cheese-title">
      <div className="detail-head">
        <div className="head-actions">
          {position && <span className="pos">{position}</span>}
          <button className="hbtn step" onClick={onPrev} aria-label="Previous cheese" title="Previous (←)">
            ‹
          </button>
          <button className="hbtn step" onClick={onNext} aria-label="Next cheese" title="Next (→)">
            ›
          </button>
          <button
            className="hbtn copy"
            onClick={copyLink}
            aria-label={sheet ? "Share a link to this cheese" : "Copy a link to this cheese"}
          >
            {copied === "done"
              ? "Copied ✓"
              : copied === "failed"
                ? "Couldn't copy"
                : sheet
                  ? "Share"
                  : "Copy link"}
          </button>
          {/* A button's changing label is not announced; this is. */}
          <span className="sr-only" role="status">
            {copied === "done" ? "Link copied" : copied === "failed" ? "Couldn't copy the link" : ""}
          </span>
          <button className="hbtn close-x" onClick={onClose} aria-label="Close detail">
            ×
          </button>
        </div>
        <div className="title-row">
          <h2 id="cheese-title">{cheese.name}</h2>
          <HeartButton
            hearted={hearted}
            name={cheese.name}
            onToggle={onToggleHeart}
            className="in-head"
          />
        </div>
        <div className="where">
          {creamery ? (
            <>
              {logoUrl && <LogoMark src={logoUrl} className="where-logo" />}
              <button className="linkish" onClick={() => onOpenCreamery(creamery.id)}>
                {creamery.name}
              </button>
              {` · ${creamery.city}`}
              {creamery.county ? ` · ${creamery.county} County` : ""}
            </>
          ) : (
            cheese.creamery_id
          )}
        </div>
        <div className="tags" style={{ marginTop: "0.5rem" }}>
          {creamery?.status === "closed" && <span className="pill closed">Creamery closed</span>}
          {cheese.wisconsin_original && <span className="pill wo">Wisconsin original</span>}
          {cheese.raw_milk && <span className="pill raw">Raw milk</span>}
          {awards.length > 0 && (
            <span className="pill award">
              {awards.length} award{awards.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
        {/* aria-disabled, not disabled: the full-board sentence is the
            instruction, so it stays in the tab order and at full contrast. */}
        <button
          className={`board-btn${onBoard ? " on" : ""}`}
          onClick={() => {
            if (!onBoard && boardFull) return;
            onToggleBoard();
          }}
          aria-disabled={!onBoard && boardFull ? true : undefined}
          aria-pressed={onBoard}
        >
          {onBoard
            ? "On the board — remove it"
            : boardFull
              ? "Board is full — remove a cheese to add this one"
              : "Add to the board"}
        </button>
      </div>

      {imageUrl && (
        <section>
          <DraftPhoto
            src={imageUrl}
            alt={`${cheese.name} — product photo (draft)`}
            className="detail-photo"
          />
          <p className="aka" style={{ marginTop: "0.45rem", marginBottom: 0 }}>
            Product photo from the creamery&apos;s site — internal draft,
            pending permission. Not for publication.
          </p>
        </section>
      )}

      {blurb && (
        <section>
          <h3>In their words</h3>
          <p className="detail-blurb">“{blurb}”</p>
          <p className="aka" style={{ marginTop: "0.35rem", marginBottom: 0 }}>
            — {creamery?.name ?? "the creamery"}, from their product page
          </p>
        </section>
      )}

      {highlight && (
        <section className={`highlight${highlight.type === "sponsored" ? " sponsored" : ""}`}>
          <span className="kicker">
            {highlight.type === "sponsored"
              ? `Sponsored · ${highlight.sponsor}`
              : "From the cheese desk"}
          </span>
          <p style={{ marginTop: "0.25rem" }}>{highlight.label}</p>
        </section>
      )}

      <section className="specimen">
        <Wedge cheese={cheese} className="detail-wedge" />
        <p className="aka specimen-note">
          Drawn from the census record: type, rind, age and add-ins. Not a
          photograph.
        </p>
      </section>

      {cheese.description && (
        <section>
          <p className="summary">{cheese.description}</p>
        </section>
      )}

      <section>
        <h3>The facts</h3>
        <dl className="facts">
          <dt>Family</dt>
          <dd>
            <FamilyIcon family={cheese.family} />
            {familyLabel(cheese.family)}
          </dd>
          <dt>Texture</dt>
          <dd>{TEXTURE_LABEL[cheese.texture] ?? cheese.texture}</dd>
          <dt>Age</dt>
          <dd>{AGE_LABEL[cheese.age_band] ?? cheese.age_band}</dd>
          <dt>Rind</dt>
          <dd>{RIND_LABEL[cheese.rind] ?? cheese.rind}</dd>
          <dt>Color</dt>
          <dd>{COLOR_LABEL[cheese.color] ?? cheese.color}</dd>
          <dt>Milk</dt>
          <dd>{milkLine}</dd>
        </dl>
      </section>

      <section>
        <h3>Flavor notes</h3>
        <div className="flavor-row">
        <FlavorWheel flavor={cheese.flavor} className="detail-wheel" />
        <div className="tags">
          {cheese.flavor.map((f) => (
            <button
              className={flavorClass(f)}
              key={f}
              onClick={() => onSearchTerm(labelize(f))}
              title={`Every cheese tagged ${labelize(f)}`}
            >
              <FlavorIcon term={f} />
              {chipLabel(f)}
            </button>
          ))}
        </div>
        </div>
        <p className="aka chip-hint">Tap a note or an ingredient to find every cheese that shares it.</p>
        {cheese.add_ins.length > 0 && (
          <>
            <h3 style={{ marginTop: "0.9rem" }}>Made with</h3>
            <div className="tags">
              {cheese.add_ins.map((a) => (
                <button
                  className="tag addin"
                  key={a}
                  onClick={() => onSearchTerm(labelize(a))}
                  title={`Every cheese made with ${labelize(a)}`}
                >
                  {chipLabel(a)}
                </button>
              ))}
            </div>
          </>
        )}
      </section>

      {awards.length > 0 && (
        <section>
          <h3>Contest record</h3>
          {awards.map((award) => (
            <div className="award-row" key={award.id}>
              <span className={`medal medal-${award.placement}`}>
                {PLACEMENT[award.placement]}
              </span>
              <span className="what">
                {CONTEST[award.contest]} {award.year}
                {award.champion && <span className="pill champ">Champion</span>}
                {award.finalist && !award.champion && (
                  <span className="pill top20">Top 20</span>
                )}
                <span className="cls">
                  class {award.class_number} · {award.class_name}
                </span>
              </span>
              {award.score !== null && (
                <span className="score">
                  <span className="sr-only">score </span>
                  {award.score.toFixed(3)}
                </span>
              )}
            </div>
          ))}
        </section>
      )}

      {similar.length > 0 && (
        <section>
          <h3>Similar cheeses to try</h3>
          {similar.map(({ cheese: match, creamery: maker, score }) => (
            <button
              type="button"
              className="sim-row"
              key={match.id}
              onClick={() => onOpenCheese(match.id)}
            >
              <span className="sim-what">
                <span className="sim-name">{match.name}</span>
                <span className="sim-maker">
                  {maker?.name}
                  {maker?.county ? ` · ${maker.county} Co.` : ""}
                </span>
                <span className="sim-notes">{notesLine(cheese.flavor, match.flavor)}</span>
              </span>
              <FlavorWheel flavor={match.flavor} against={cheese.flavor} className="sim-wheel" />
              <span className="sim-score" aria-label={`match strength ${Math.round(score)} of 100`}>
                <span className="sim-track">
                  <span className="sim-fill" style={{ width: `${Math.round(score)}%` }} />
                </span>
                <span className="sim-num">{Math.round(score)}</span>
              </span>
            </button>
          ))}
          <p className="aka" style={{ marginTop: "0.5rem" }}>
            On each dial, a solid petal is a flavor note the two share, an
            outlined petal is new in that cheese, and a grey stub is a note
            only this one has. Scored on family, texture, age, milk, flavor and add-ins — not on
            popularity.
          </p>
        </section>
      )}

      {creamery && makerCount > 1 && (
        <section>
          <h3>More from this creamery</h3>
          <p>
            <button className="linkish" onClick={() => onBrowseMaker(creamery.id)}>
              All {makerCount} {creamery.name} cheeses in the catalog →
            </button>
          </p>
        </section>
      )}

      {/* Phones show the panel as a full-screen sheet; this thumb-sized bar is
          the way back, with the previous/next steps beside it so the header
          above can scroll away (the corner toolbar stays for desktop). */}
      <div className="sheet-bar">
        <button className="sheet-step" onClick={onPrev} aria-label="Previous cheese">
          ‹
        </button>
        <button className="sheet-back" onClick={onClose}>
          ← {backLabel}
        </button>
        <button className="sheet-step" onClick={onNext} aria-label="Next cheese">
          ›
        </button>
      </div>
    </aside>
  );
}

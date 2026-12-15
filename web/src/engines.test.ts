import { QUIZ, formatAnswers, parseAnswers, quizMatches } from "./quiz";
import { sponsorHref } from "./count";
import { describe, expect, it } from "vitest";
import type { Award, Cheese, Creamery, WeeklyTrio } from "./types";
import {
  boardCoverage,
  boardNudges,
  completeBoard,
  suggestForBoard,
  weakestPick,
} from "./boards";
import { activeTrio, awardCitation, fold, recommend } from "./data";

/* The two pure engines — the similarity-driven recommender and the board's
   variety scorer — are the parts of the front end with rules worth pinning:
   determinism, the mirror-name rule, the per-creamery cap, and the promise
   that awards never outrank fit. Everything here runs against small synthetic
   fixtures so a data refresh can never flip a test. */

function cheese(partial: Partial<Cheese> & { id: string; creamery_id: string }): Cheese {
  return {
    name: partial.id.split("--")[1].replace(/-/g, " "),
    family: "cheddar",
    milk: ["cow"],
    texture: "semi_hard",
    age_band: "medium",
    rind: "none",
    color: "orange",
    flavor: ["sharp", "buttery"],
    add_ins: [],
    raw_milk: null,
    trademarked: false,
    wisconsin_original: false,
    description: null,
    description_generated: true,
    image: null,
    similar: [],
    ...partial,
  };
}

function creamery(id: string, county: string, status: "active" | "closed" = "active"): Creamery {
  return {
    id,
    name: id,
    aka: [],
    city: "Somewhere",
    county,
    lat: 44,
    lng: -89,
    address: "",
    phone: null,
    home_plant: null,
    website: null,
    retail: { store: false, mail_order: false, online: false },
    plants: [],
    dfw_company_id: null,
    founded: null,
    status,
    editorial: { summary: null, visit_notes: null, photo: null },
  };
}

const creameries = new Map(
  [
    creamery("a", "Dane"),
    creamery("b", "Green"),
    creamery("c", "Door"),
    creamery("d", "Brown"),
    creamery("z", "Green", "closed"),
  ].map((c) => [c.id, c]),
);
const noAwards = new Map<string, Award[]>();

const pool: Cheese[] = [
  cheese({ id: "a--cheddar", creamery_id: "a" }),
  cheese({ id: "b--cheddar", creamery_id: "b" }), // plain-variant mirror of a--cheddar
  cheese({
    id: "b--brie",
    creamery_id: "b",
    family: "bloomy",
    texture: "soft",
    age_band: "young",
    rind: "bloomy",
    flavor: ["creamy", "mushroomy"],
  }),
  cheese({
    id: "b--gouda",
    creamery_id: "b",
    family: "gouda_edam",
    texture: "hard",
    age_band: "extra_aged",
    flavor: ["caramel", "nutty"],
  }),
  cheese({
    id: "c--feta",
    creamery_id: "c",
    family: "brined",
    texture: "soft",
    age_band: "fresh",
    milk: ["sheep"],
    flavor: ["salty", "tangy"],
  }),
  cheese({
    id: "c--blue",
    creamery_id: "c",
    family: "blue",
    texture: "semi_soft",
    age_band: "aged",
    flavor: ["pungent", "salty"],
  }),
];
const byId = new Map(pool.map((c) => [c.id, c]));

describe("board suggestions", () => {
  it("never suggests a cheese whose name is already on the board", () => {
    const picks = [byId.get("a--cheddar")!];
    const ids = suggestForBoard(picks, 5, pool, creameries, noAwards).map((s) => s.cheese.id);
    expect(ids).not.toContain("b--cheddar");
  });

  it("answers the meter's nudge first, and says so", () => {
    const picks = [byId.get("a--cheddar")!];
    const cov = boardCoverage(picks, creameries);
    expect(boardNudges(picks, 5, cov)[0].want).toBe("soft");
    const [top] = suggestForBoard(picks, 5, pool, creameries, noAwards);
    // The gouda adds more raw novelty, but the board asked for something soft;
    // the sheep-milk feta answers it and leads.
    expect(top.cheese.id).toBe("c--feta");
    expect(top.gains[0]).toBe("needed: soft");
    expect(top.gains).toEqual(expect.arrayContaining(["soft", "fresh", "sheep milk"]));
  });

  it("never suggests a closed creamery's cheese, and asks to swap one out", () => {
    const gone = cheese({ id: "z--limburger", creamery_id: "z", family: "washed_rind", texture: "soft" });
    const picks = [byId.get("a--cheddar")!, gone];
    const cov = boardCoverage(picks, creameries);
    expect(boardNudges(picks, 5, cov)[0].text).toMatch(/has closed/);
    const ids = suggestForBoard(picks, 5, [...pool, gone], creameries, noAwards).map((s) => s.cheese.id);
    expect(ids).not.toContain("z--limburger");
    expect(weakestPick(picks, creameries)?.id).toBe("z--limburger");
  });

  it("keeps ranking a full board when asked, so a swap can answer the nudge", () => {
    const picks = [byId.get("a--cheddar")!, byId.get("b--gouda")!, byId.get("c--blue")!];
    expect(suggestForBoard(picks, 3, pool, creameries, noAwards)).toEqual([]);
    const swaps = suggestForBoard(picks, 3, pool, creameries, noAwards, 4, { allowFull: true });
    expect(swaps.map((s) => s.cheese.id)).toContain("c--feta");
    // The board can best spare the pick carrying the fewest unique facets.
    expect(weakestPick(picks, creameries)).not.toBeNull();
  });

  it("caps a creamery at two picks", () => {
    const picks = [byId.get("b--brie")!, byId.get("b--gouda")!];
    const ids = suggestForBoard(picks, 7, pool, creameries, noAwards).map((s) => s.cheese.id);
    expect(ids.every((id) => !id.startsWith("b--"))).toBe(true);
  });

  it("chips each gain once even when texture and age share a label", () => {
    const [top] = suggestForBoard([byId.get("a--cheddar")!], 5, pool, creameries, noAwards);
    expect(new Set(top.gains).size).toBe(top.gains.length);
  });

  it("lets an award nudge but never outrank fit", () => {
    // A champion that duplicates the board's only pick structurally (same
    // texture, age, milk, flavors, family) must trail every cheese that adds
    // something — the award bonus is smaller than any single structural gain.
    // Its own creamery, so the one-per-creamery display cap can't hide it.
    const champion = cheese({
      id: "d--champion-cheddar",
      creamery_id: "d",
      name: "Champion Cheddar",
    });
    const awards = new Map<string, Award[]>([
      [champion.id, [{ id: "x", champion: true } as Award]],
    ]);
    const picks = [byId.get("a--cheddar")!];
    const ranked = suggestForBoard(picks, 7, [...pool, champion], creameries, awards);
    const ids = ranked.map((s) => s.cheese.id);
    expect(ids[0]).not.toBe(champion.id);
    expect(ids.indexOf(champion.id)).toBeGreaterThan(ids.indexOf("c--feta"));
    expect(ranked.find((s) => s.cheese.id === champion.id)?.gains).toContain("award winner");
  });
});

describe("completeBoard", () => {
  it("fills to size, deterministically", () => {
    const once = completeBoard([], 5, pool, creameries, noAwards).map((c) => c.id);
    const twice = completeBoard([], 5, pool, creameries, noAwards).map((c) => c.id);
    expect(once).toHaveLength(5);
    expect(twice).toEqual(once);
  });

  it("breaks ties per reader with a salt, stably", () => {
    const salted = completeBoard([], 5, pool, creameries, noAwards, "reader-1").map((c) => c.id);
    const again = completeBoard([], 5, pool, creameries, noAwards, "reader-1").map((c) => c.id);
    expect(salted).toHaveLength(5);
    expect(again).toEqual(salted);
  });

  it("stops short when the pool cannot fill the board", () => {
    const filled = completeBoard([], 7, pool.slice(0, 2), creameries, noAwards);
    expect(filled).toHaveLength(1); // the second cheddar is a mirror name
  });
});

describe("boardNudges", () => {
  it("says nothing about an empty board", () => {
    expect(boardNudges([], 5, boardCoverage([], creameries))).toEqual([]);
  });

  it("names the biggest gaps, two at most", () => {
    const picks = [byId.get("a--cheddar")!];
    const nudges = boardNudges(picks, 5, boardCoverage(picks, creameries));
    expect(nudges).toHaveLength(2);
    expect(nudges[0].text).toMatch(/Nothing soft yet/);
  });

  it("is quiet when the spread is sound", () => {
    const picks = ["a--cheddar", "b--brie", "c--feta", "c--blue", "b--gouda"].map(
      (id) => byId.get(id)!,
    );
    expect(boardNudges(picks, 5, boardCoverage(picks, creameries))).toEqual([]);
  });
});

describe("recommend", () => {
  const withSimilar = new Map(
    pool.map((c) => [
      c.id,
      {
        ...c,
        similar:
          c.id === "a--cheddar"
            ? [
                { cheese_id: "b--cheddar", score: 100 },
                { cheese_id: "b--gouda", score: 60 },
                { cheese_id: "c--blue", score: 20 },
              ]
            : [],
      },
    ]),
  );

  it("skips saved cheeses and mirror names, and attributes each pick", () => {
    const picks = recommend(["a--cheddar"], withSimilar, () => true);
    const ids = picks.map((p) => p.cheese.id);
    expect(ids).not.toContain("a--cheddar");
    expect(ids).not.toContain("b--cheddar"); // same folded name as the saved cheese
    expect(ids[0]).toBe("b--gouda");
    expect(picks[0].because.id).toBe("a--cheddar");
  });
});

describe("helpers", () => {
  it("folds case and diacritics", () => {
    expect(fold("Butterkäse")).toBe("butterkase");
  });

  it("cites a win the way the card does", () => {
    const award = {
      champion: false,
      placement: 1,
      finalist: true,
      class_name: "Lowfat Cheeses",
      contest: "wccc",
      year: 2026,
    } as Award;
    expect(awardCitation(award)).toBe("1st · Top 20 · Lowfat Cheeses · World Championship 2026");
  });
});

describe("this week's three", () => {
  const trio = (partial: Partial<WeeklyTrio> & { id: string }): WeeklyTrio => ({
    source: "editorial",
    name: "The cheese desk",
    url: null,
    picks: [],
    starts: "2026-11-01",
    ends: "2026-12-31",
    ...partial,
  });
  const desk = trio({ id: "desk" });
  const sold = trio({ id: "sold", source: "sponsored", starts: "2026-12-07", ends: "2026-12-13" });

  it("shows the cheese desk on an unsold week", () => {
    expect(activeTrio([desk, sold], "2026-12-01")?.id).toBe("desk");
  });

  it("gives a sold week to the business, first day to last", () => {
    expect(activeTrio([desk, sold], "2026-12-07")?.id).toBe("sold");
    expect(activeTrio([desk, sold], "2026-12-13")?.id).toBe("sold");
    expect(activeTrio([desk, sold], "2026-12-14")?.id).toBe("desk");
  });

  it("prefers the newer of two cheese-desk trios", () => {
    const newer = trio({ id: "newer", starts: "2026-12-01" });
    expect(activeTrio([desk, newer], "2026-12-02")?.id).toBe("newer");
  });

  it("shows nothing outside every window", () => {
    expect(activeTrio([desk, sold], "2027-01-01")).toBeNull();
  });
});

import { wedgeSpec } from "./wedge";

describe("wedgeSpec: the drawing is a function of the record", () => {
  const base = {
    id: "a--b",
    name: "Cheddar",
    creamery_id: "a",
    family: "cheddar",
    milk: ["cow"],
    texture: "semi_hard",
    age_band: "medium",
    rind: "none",
    color: "orange",
    flavor: ["sharp", "tangy"],
    add_ins: [] as string[],
    raw_milk: null,
    trademarked: false,
    wisconsin_original: false,
    description: null,
    description_generated: true,
    image: null,
    similar: [],
  };

  it("is stable: the same record always draws the same cheese", () => {
    expect(wedgeSpec(base)).toEqual(wedgeSpec({ ...base }));
  });

  it("takes colour from the record's field, never from the name", () => {
    const orange = wedgeSpec(base).paste;
    expect(wedgeSpec({ ...base, name: "White Cheddar" }).paste).toBe(orange);
    expect(wedgeSpec({ ...base, color: "ivory" }).paste).not.toBe(orange);
    expect(wedgeSpec({ ...base, color: "marbled" }).marble).not.toBeNull();
  });

  it("draws a fleck set for every add-in and none without", () => {
    expect(wedgeSpec(base).flecks).toEqual([]);
    const s = wedgeSpec({ ...base, add_ins: ["dill", "garlic"] });
    expect(s.flecks.map((f) => f.term)).toEqual(["dill", "garlic"]);
  });

  it("chooses the form from family and rind", () => {
    expect(wedgeSpec(base).form).toBe("block");
    expect(wedgeSpec({ ...base, family: "gouda_edam", rind: "wax" }).form).toBe("wedge");
    expect(wedgeSpec({ ...base, family: "curds", name: "Cheese Curds" }).form).toBe("curds");
    expect(wedgeSpec({ ...base, family: "blue", rind: "natural" }).veins).toBe(true);
  });
});

describe("sponsorHref", () => {
  it("tags the business's link and keeps what it already had", () => {
    const tagged = new URL(sponsorHref("https://example.com/shop?ref=wpr#cheese"));
    expect(tagged.searchParams.get("ref")).toBe("wpr");
    expect(tagged.searchParams.get("utm_source")).toBe("wausaupilotandreview");
    expect(tagged.searchParams.get("utm_campaign")).toBe("cheese-census-weekly-three");
    expect(tagged.hash).toBe("#cheese");
  });
});

describe("the match quiz", () => {
  const pool = [
    cheese({ id: "a--mild-colby", creamery_id: "a", family: "colby_jack", texture: "semi_soft", flavor: ["mild", "milky"] }),
    cheese({ id: "b--mild-colby", creamery_id: "b", family: "colby_jack", texture: "semi_soft", flavor: ["mild", "milky"] }),
    cheese({ id: "b--havarti", creamery_id: "b", family: "semi_soft_table", texture: "semi_soft", flavor: ["buttery", "creamy"] }),
    cheese({ id: "c--pepper-jack", creamery_id: "c", family: "colby_jack", texture: "semi_soft", flavor: ["mild", "peppery"], add_ins: ["jalapeno"] }),
    cheese({ id: "d--aged-blue", creamery_id: "d", family: "blue", texture: "semi_hard", flavor: ["sharp", "pungent"] }),
  ];
  const none = () => 0;
  // mild · sliced · nutty · plain · familiar
  const mild = [0, 1, 0, 0, 0];

  it("reads its answers back from a link and stops at the first bad one", () => {
    expect(parseAnswers(formatAnswers(mild))).toEqual(mild);
    expect(parseAnswers("0.1.9.0.0")).toEqual([0, 1]);
    expect(parseAnswers("0.1.0.0.0.0.0")).toHaveLength(QUIZ.length);
    expect(parseAnswers(null)).toEqual([]);
  });

  it("answers nothing until all five are in", () => {
    expect(quizMatches([0, 1], pool, none)).toEqual([]);
  });

  it("is stable, and never repeats a maker or a mirrored name", () => {
    const first = quizMatches(mild, pool, none).map((m) => m.cheese.id);
    expect(quizMatches(mild, [...pool].reverse(), none).map((m) => m.cheese.id)).toEqual(first);
    expect(first[0]).toBe("a--mild-colby");
    expect(first).not.toContain("b--mild-colby");
    expect(new Set(first.map((id) => id.split("--")[0])).size).toBe(first.length);
  });

  it("lets awards break a tie but never outrank fit", () => {
    const wins = (id: string) => (id === "b--mild-colby" ? 5 : id === "d--aged-blue" ? 50 : 0);
    const ids = quizMatches(mild, pool, wins).map((m) => m.cheese.id);
    expect(ids[0]).toBe("b--mild-colby");
    expect(ids).not.toContain("d--aged-blue");
  });

  it("gives heat to a reader who asked for heat, and says why", () => {
    const [top] = quizMatches([0, 1, 3, 2, 0], pool, none);
    expect(top.cheese.id).toBe("c--pepper-jack");
    expect(top.because).toContain("some heat");
  });
});

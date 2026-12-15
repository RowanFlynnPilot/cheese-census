import type { Cheese } from "./types";
import { fold } from "./data";

/** The match quiz: five plain questions, each answer a set of census fields,
 *  and three cheeses out. Like the recommender and the board scorer it is a
 *  pure, deterministic function of the records: the same five answers always
 *  give the same three, so the link (?view=quiz&quiz=0.2.1.0.1) IS the result.
 *  Nothing is learned from the reader and nothing is stored. */

export interface QuizAnswer {
  label: string;
  /** Shown on a result as the reason it matched. */
  because: string;
  /** How well a cheese fits this answer, 0 to 1. null: the answer asks for
   *  nothing ("either way") and the question drops out of the score. */
  fit: ((c: Cheese) => number) | null;
}

export interface QuizQuestion {
  key: string;
  ask: string;
  /** Two of the five are matters of fact (how it is eaten, what is in it)
   *  and count double; the rest are leanings. */
  weight: number;
  answers: QuizAnswer[];
}

const has = (c: Cheese, notes: string[]) => notes.filter((n) => c.flavor.includes(n)).length;
/** Two of an answer's notes is a full match; one is half. */
const notes = (wanted: string[], avoid: string[] = []) => (c: Cheese) =>
  has(c, avoid) ? 0 : Math.min(1, has(c, wanted) / 2);
const oneOf = (field: "texture" | "family", values: string[]) => (c: Cheese) =>
  values.includes(c[field]) ? 1 : 0;
const withAny = (addIns: string[]) => (c: Cheese) =>
  c.add_ins.some((a) => addIns.includes(a)) ? 1 : 0;

const HERBS = ["dill", "garlic", "onion", "chive", "basil", "tomato", "caraway", "leek", "olive",
  "fenugreek", "cumin", "truffle", "morel", "bacon"];
const HEAT = ["jalapeno", "chipotle", "habanero", "ghost_pepper", "horseradish", "peppercorn"];
const FRUIT = ["cranberry", "cherry", "maple", "apple", "mango", "cinnamon", "almond"];
const FAMILIAR = ["cheddar", "colby_jack", "alpine", "gouda_edam", "pasta_filata", "semi_soft_table", "curds"];

export const QUIZ: QuizQuestion[] = [
  {
    key: "strength",
    ask: "How strong do you like your cheese?",
    weight: 1.5,
    answers: [
      { label: "Mild and easy", because: "mild",
        fit: notes(["mild", "milky", "buttery", "creamy"], ["sharp", "pungent", "funky"]) },
      { label: "Somewhere in the middle", because: "medium strength",
        fit: notes(["nutty", "sweet", "tangy", "savory", "buttery"], ["pungent", "funky"]) },
      { label: "Sharp and strong", because: "sharp or strong",
        fit: notes(["sharp", "pungent", "funky", "crystalline"]) },
    ],
  },
  {
    key: "texture",
    ask: "How will you eat it?",
    weight: 2,
    answers: [
      { label: "Spread or spooned", because: "soft", fit: oneOf("texture", ["fresh", "soft"]) },
      { label: "Sliced or melted", because: "slices and melts", fit: oneOf("texture", ["semi_soft"]) },
      { label: "Cut in chunks, or grated", because: "firm", fit: oneOf("texture", ["semi_hard", "hard"]) },
    ],
  },
  {
    key: "leaning",
    ask: "Which of these sounds best?",
    weight: 1.5,
    answers: [
      { label: "Nutty and a little sweet", because: "nutty or sweet",
        fit: notes(["nutty", "sweet", "caramel", "toasty"]) },
      { label: "Tangy and bright", because: "tangy",
        fit: notes(["tangy", "salty", "briny", "fruity"]) },
      { label: "Earthy and savory", because: "earthy or savory",
        fit: notes(["earthy", "savory", "mushroomy", "grassy"]) },
      { label: "Smoky or peppery", because: "smoky or peppery",
        fit: (c) => (has(c, ["smoky", "peppery"]) ? 1 : 0) },
    ],
  },
  {
    key: "addins",
    ask: "Plain, or with something in it?",
    weight: 2,
    answers: [
      { label: "Plain", because: "plain", fit: (c) => (c.add_ins.length ? 0 : 1) },
      { label: "Herbs, garlic or onion", because: "herbs or garlic", fit: withAny(HERBS) },
      { label: "Some heat", because: "some heat", fit: withAny(HEAT) },
      { label: "Fruit or something sweet", because: "fruit or sweet", fit: withAny(FRUIT) },
      { label: "Either way", because: "", fit: null },
    ],
  },
  {
    key: "adventure",
    ask: "A favorite, or something new?",
    weight: 1,
    answers: [
      { label: "A familiar favorite", because: "a familiar kind",
        fit: (c) => (FAMILIAR.includes(c.family) && c.milk.every((m) => m === "cow") ? 1 : 0) },
      { label: "Something I haven't tried", because: "off the usual path",
        fit: (c) => (!FAMILIAR.includes(c.family) || c.milk.some((m) => m !== "cow") ? 1 : 0) },
    ],
  },
];

/** "0.2.1.0.1" ⇄ [0, 2, 1, 0, 1]. Anything malformed, or out of range for its
 *  question, ends the list there: a broken link opens the quiz at that question. */
export function parseAnswers(param: string | null): number[] {
  if (!param) return [];
  const out: number[] = [];
  for (const [i, part] of param.split(".").entries()) {
    const n = /^\d$/.test(part) ? Number(part) : -1;
    if (i >= QUIZ.length || n < 0 || n >= QUIZ[i].answers.length) break;
    out.push(n);
  }
  return out;
}

export const formatAnswers = (answers: number[]) => answers.join(".");

export interface QuizMatch {
  cheese: Cheese;
  /** The reasons it matched, in question order. */
  because: string[];
}

/** The three best fits, one per maker and one per folded name (plain variants
 *  of a type mirror each other across makers). Awards break a tie and never
 *  outrank fit; the id breaks what is left, so the result is stable. Fewer
 *  than three come back when fewer than three fit. */
export function quizMatches(
  answers: number[],
  cheeses: Cheese[],
  awardCount: (id: string) => number,
  limit = 3,
): QuizMatch[] {
  if (answers.length !== QUIZ.length) return [];
  const chosen = QUIZ.map((q, i) => ({ q, a: q.answers[answers[i]] }));
  const scored = cheeses.map((cheese) => {
    let score = 0;
    const because: string[] = [];
    for (const { q, a } of chosen) {
      if (!a.fit) continue;
      const fit = a.fit(cheese);
      score += fit * q.weight;
      if (fit >= 0.5) because.push(a.because);
    }
    return { cheese, score, because };
  });
  scored.sort(
    (x, y) =>
      y.score - x.score ||
      awardCount(y.cheese.id) - awardCount(x.cheese.id) ||
      x.cheese.id.localeCompare(y.cheese.id),
  );
  const names = new Set<string>();
  const makers = new Set<string>();
  const picks: QuizMatch[] = [];
  // A cheese that fits less than half of what was asked is not a match,
  // even when the slot would otherwise stay empty.
  const asked = chosen.reduce((sum, { q, a }) => sum + (a.fit ? q.weight : 0), 0);
  for (const { cheese, score, because } of scored) {
    if (score <= 0 || score < asked / 2) break;
    const name = fold(cheese.name);
    if (names.has(name) || makers.has(cheese.creamery_id)) continue;
    names.add(name);
    makers.add(cheese.creamery_id);
    picks.push({ cheese, because });
    if (picks.length >= limit) break;
  }
  return picks;
}

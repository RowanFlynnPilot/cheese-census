import { useMemo } from "react";
import type { Cheese } from "../types";
import FlavorWheel from "./FlavorWheel";
import Wedge from "./Wedge";

/** How to read the drawings and the flavor dial, shown in About. The
 *  examples are real records picked by rule from the catalog (the first
 *  cheese that shows each mark), so the key can never show a mark the
 *  drawings do not make. */

const EXAMPLES: { test: (c: Cheese) => boolean; says: string }[] = [
  {
    test: (c) => c.family === "cheddar" && c.color === "orange" && !c.add_ins.length,
    says: "The shape is how the cheese is usually cut: a block, a wedge from a wheel, a ball, curds, a tub.",
  },
  {
    test: (c) => c.rind === "wax" && !c.add_ins.length,
    says: "A coloured edge is the rind: wax, a natural rind, or a washed one.",
  },
  {
    test: (c) => c.family === "alpine" && /swiss/i.test(c.name) && !/baby|lacy/i.test(c.name),
    says: "Holes are the eyes of a Swiss-style cheese.",
  },
  {
    test: (c) => c.family === "blue" && c.rind === "natural",
    says: "Blue-green marks are the veins of a blue.",
  },
  {
    test: (c) => c.color === "marbled" && !c.add_ins.length,
    says: "Two colours are a marbled cheese, such as Colby-Jack.",
  },
  {
    test: (c) => c.add_ins.includes("dill") || c.add_ins.includes("jalapeno"),
    says: "Flecks are what it is made with: green for dill or jalapeño, red for tomato, black for peppercorn.",
  },
];

export default function DrawingKey({ cheeses }: { cheeses: Cheese[] }) {
  const rows = useMemo(
    () =>
      EXAMPLES.map((e) => ({ cheese: cheeses.find(e.test), says: e.says })).filter(
        (r): r is { cheese: Cheese; says: string } => !!r.cheese,
      ),
    [cheeses],
  );
  return (
    <>
      <h3>How to read the drawings</h3>
      <p>
        Each cheese is drawn from its census record. The drawing shows the kind of cheese it is,
        not the product itself: it is not a photograph, and two makers&apos; plain Cheddars look
        alike. The body colour is the usual one for that type unless the maker&apos;s name for it
        says otherwise.
      </p>
      <ul className="key-list">
        {rows.map(({ cheese, says }) => (
          <li key={cheese.id}>
            <Wedge cheese={cheese} className="key-wedge" />
            <span>
              {says} <span className="key-eg">Shown: {cheese.name}.</span>
            </span>
          </li>
        ))}
      </ul>
      <h3>How to read the flavor dial</h3>
      <ul className="key-list">
        <li>
          <FlavorWheel flavor={["buttery", "nutty", "sweet", "tangy"]} className="key-dial" />
          <span>
            The dial holds the census&apos;s 22 flavor notes, grouped by colour: mild and creamy,
            sweet, nutty, earthy, tangy, bold. A petal is filled for each note a cheese carries.
            Every petal is the same length; the census records which notes, not how strong.
          </span>
        </li>
        <li>
          <FlavorWheel
            flavor={["buttery", "nutty", "smoky"]}
            against={["buttery", "nutty", "sweet"]}
            className="key-dial"
          />
          <span>
            Beside a similar cheese, a solid petal is a note the two share, an outlined petal is
            new in that cheese, and a short grey one is a note only the cheese you have open has.
          </span>
        </li>
      </ul>
    </>
  );
}

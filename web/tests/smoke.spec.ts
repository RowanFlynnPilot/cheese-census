import { expect, test, type Page, type TestInfo } from "@playwright/test";
import counties from "../src/counties.json" with { type: "json" };
import picks from "../../build/picks.json" with { type: "json" };

// The reader's path through the map, end to end, on the production build.
// Every test starts on the map with the data loaded, and ends by checking
// that nothing was logged as an error along the way.

const errors: string[] = [];

async function loaded(page: Page) {
  await page.goto("/cheese-census/");
  await expect(page.locator(".leaflet-marker-pane .marker")).toHaveCount(88);
  await expect(page.locator(".creamery-row")).toHaveCount(88);
}

/** Phones fold the county and the sort behind one button. */
async function unfold(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name === "phone") {
    await page.getByRole("button", { name: /County & sort/ }).click();
  }
}

/** The county outlines are drawn in the order of counties.json (by name). */
const MARATHON = counties.features.findIndex((f) => f.properties.name === "Marathon");

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await loaded(page);
});

test.afterEach(() => {
  expect(errors, "console errors").toEqual([]);
});

test("the census loads with every creamery on the map and in the list", async ({ page }) => {
  // Phones drop the noun; the tab names it.
  await expect(page.locator(".masthead .count")).toHaveText(/^88 of 88/);
  // The counties sit under the pins and the award winners wear their rings.
  await expect(page.locator(".leaflet-overlay-pane path.leaflet-interactive")).toHaveCount(72);
  expect(await page.locator(".leaflet-marker-pane .marker.has-award").count()).toBeGreaterThan(30);
});

test("the basemap is read by byte range from the site's own extract", async ({ page }) => {
  // PMTiles works only on a host that honours Range (GitHub Pages does, and
  // so must any host the census moves to): a 200 carrying all 38 MB is a
  // failure, and the pmtiles reader says so in the console.
  const slice = await page.request.get("map/wisconsin.pmtiles", { headers: { Range: "bytes=0-16383" } });
  expect(slice.status()).toBe(206);
  expect((await slice.body()).length).toBe(16384);
  // Tiles drawn from it, and OpenStreetMap credited on the map.
  await expect(page.locator(".leaflet-tile-pane canvas.leaflet-tile-loaded").first()).toBeAttached();
  await expect(page.locator(".leaflet-control-attribution")).toContainText("OpenStreetMap");
});

test("search shows its work and clears", async ({ page }) => {
  await page.getByLabel("Search creameries by name, city, county or cheese type").fill("gouda");
  await expect(page.locator(".result-strip")).toContainText("28");
  await expect(page.locator(".result-strip")).toContainText("match “gouda”");
  await expect(page.locator(".creamery-row")).toHaveCount(28);
  await expect(page.locator(".creamery-row .op-hint").first()).toHaveText("makes Gouda");
  await page.locator(".result-strip .linkish").click();
  await expect(page.locator(".creamery-row")).toHaveCount(88);
});

test("an empty search blames the filter, not the word", async ({ page }, testInfo) => {
  await unfold(page, testInfo);
  await page.getByLabel("Filter by county").selectOption("Burnett");
  await page.getByLabel("Search creameries by name, city, county or cheese type").fill("Marathon");
  await expect(page.locator(".empty-head")).toContainText("4 match “Marathon” statewide, none in Burnett County");
  await page.getByRole("button", { name: "Show all 4" }).click();
  await expect(page.locator(".creamery-row")).toHaveCount(4);
  await expect(page.locator(".filter-chip")).toHaveCount(0);
});

test("a creamery opens from the list and Escape returns focus to its row", async ({ page }) => {
  const row = page.getByRole("button", { name: /Hook's Cheese Company/ });
  await row.click();
  await expect(page.getByRole("heading", { name: "Hook's Cheese Company, Inc." })).toBeVisible();
  // Contact describes the pinned plant and dials its number.
  await expect(page.locator(".detail .tel-link")).toHaveAttribute("href", /^tel:\+1\d{10}/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".detail")).toHaveCount(0);
  await expect(row).toBeFocused();
});

test("near me sorts by distance, says so, and switches off", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 44.9591, longitude: -89.6301 });
  const nearMe = page.locator(".near-me");
  await nearMe.click();
  await expect(nearMe).toHaveText("Nearest first");
  await expect(nearMe).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".locate-note")).toContainText("Sorted nearest first: Mullins Cheese, Inc. in Mosinee is 17 mi away.");
  await expect(page.locator(".creamery-row").first()).toContainText("Mullins Cheese");
  await expect(page.getByLabel("Sort creameries")).toHaveValue("distance");
  await nearMe.click();
  await expect(nearMe).toHaveText("Near me");
  await expect(page.locator(".locate-note")).toHaveCount(0);
  await expect(page.getByLabel("Sort creameries")).toHaveValue("name");
});

test("a county tap filters the list and shows as a chip", async ({ page }, testInfo) => {
  if (testInfo.project.name === "phone") {
    await page.getByRole("button", { name: "Show map" }).click();
  }
  // Marathon County's outline, pressed near the Mosinee pin. A raw press: an
  // SVG path's actionability checks stall on a phone. The press must reach
  // Marathon County's own outline and clear every pin's reach — the pins
  // take no pointer events and the map resolves a press within half a hit
  // box (22 px on touch) to the nearest pin — so the test looks outward
  // from the pin for the first such point.
  await expect(page.locator(".leaflet-overlay-pane path.leaflet-interactive")).toHaveCount(72);
  const pin = page.locator('.leaflet-marker-icon[title="Mullins Cheese, Inc."]');
  const box = await pin.boundingBox();
  if (!box) throw new Error("the Mosinee pin has no box");
  const point = await page.evaluate(
    ([cx, cy, index, clear]) => {
      const county = document.querySelectorAll(".leaflet-overlay-pane path.leaflet-interactive")[index];
      const pins = [...document.querySelectorAll(".leaflet-marker-icon")].map((el) => {
        const r = el.getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      });
      const free = (x: number, y: number) => pins.every(([px, py]) => Math.hypot(px - x, py - y) > clear);
      for (let r = clear; r <= 120; r += 6) {
        for (const [dx, dy] of [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [-1, -1]]) {
          const x = cx + dx * r;
          const y = cy + dy * r;
          if (free(x, y) && document.elementFromPoint(x, y) === county) return [x, y];
        }
      }
      return null;
    },
    [box.x + box.width / 2, box.y + box.height / 2, MARATHON, testInfo.project.name === "phone" ? 26 : 18] as const,
  );
  if (!point) throw new Error("no free point on Marathon County near the Mosinee pin");
  if (testInfo.project.name === "phone") await page.touchscreen.tap(point[0], point[1]);
  else await page.mouse.click(point[0], point[1]);
  await expect(page).toHaveURL(/county=Marathon/);
  await expect(page.locator(".filter-chip").first()).toHaveText(/Marathon County/);
  // A phone showing the map carries the chip over the map too — the list
  // with the sidebar's chip is on the other pane.
  if (testInfo.project.name === "phone") {
    await expect(page.locator(".map-chips .filter-chip")).toBeVisible();
  }
  await expect(page.locator(".leaflet-marker-pane .marker")).toHaveCount(4);
  // "Wisconsin" means the state: it clears the county and frames every pin.
  await page.getByRole("button", { name: /Show all of Wisconsin/ }).click();
  await expect(page).not.toHaveURL(/county=/);
  await expect(page.locator(".leaflet-marker-pane .marker")).toHaveCount(88);
});

test("a cluster tap zooms with a label, then the chooser picks", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "the thumb's path: touch only");
  await page.getByRole("button", { name: "Show map" }).click();
  // Raw touch at the pin's centre: a thumb, not an element click.
  const pin = page.locator('.leaflet-marker-icon[title="Emmi Roth USA"]');
  const tapPin = async () => {
    const box = await pin.boundingBox();
    if (!box) throw new Error("the Emmi Roth pin has no box");
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  await tapPin();
  await expect(page.locator(".map-zoom-hint")).toContainText("creameries here — zooming in");
  await expect(page.locator(".map-zoom-hint")).toBeEmpty({ timeout: 4_000 });
  await tapPin();
  const chooser = page.locator(".pin-chooser");
  await expect(chooser).toBeVisible();
  await expect(chooser).toContainText("creameries here — pick one");
  await chooser.getByRole("button", { name: /Emmi Roth USA/ }).click();
  await expect(page.getByRole("heading", { name: "Emmi Roth USA" })).toBeVisible();
  await expect(page.locator(".sheet-back")).toHaveText("← Back to the map");
  await expect(page.locator(".detail .contact")).toContainText("The Monroe plant is pinned");
});

test("panels open without a view transition when motion is reduced", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "reduced-motion", "the reduced-motion project only");
  await page.getByRole("button", { name: /Agropur/ }).first().click();
  await expect(page.getByRole("heading", { name: "Agropur, Inc." })).toBeVisible();
  const transitioned = await page.evaluate(() =>
    document.getAnimations().some((a) => "animationName" in a && (a as CSSAnimation).animationName === "panel-in"),
  );
  expect(transitioned).toBe(false);
});

test("this week's three opens a cheese and seeds the board", async ({ page }) => {
  // The slot is dated; pin the clock inside the first trio's window so the
  // test does not expire with it.
  const trio = picks[0];
  test.skip(!trio, "no weekly trio in the data");
  await page.clock.setFixedTime(new Date(`${trio.starts}T12:00:00`));
  await page.goto("/cheese-census/?view=cheeses");
  const card = page.locator(".cheese-pane .trio");
  await expect(card).toBeVisible();
  await expect(card.locator(".kicker")).toHaveText(
    trio.source === "sponsored" ? "Sponsored" : "From the cheese desk",
  );
  await expect(card.locator(".trio-pick")).toHaveCount(3);

  await card.locator(".trio-pick").first().click();
  await expect(page.locator(".cheese-detail, .detail").first()).toBeVisible();
  await page.keyboard.press("Escape");

  await card.getByRole("button", { name: "Start a board with these" }).click();
  await expect(page).toHaveURL(/view=board/);
  for (const pick of trio.picks) {
    await expect(page).toHaveURL(new RegExp(pick.cheese_id));
  }
  // Already on the board, so the builder does not offer the same three again.
  await expect(page.locator(".board-pane .trio")).toHaveCount(0);
});

test("every cheese is drawn, and a board draws its picks", async ({ page }) => {
  await page.goto("/cheese-census/?view=cheeses");
  // The production build carries no photos, so every card wears its drawing.
  const cards = page.locator(".cheese-grid .cheese-card");
  await expect(cards.first()).toBeVisible();
  await expect(cards.first().locator("svg.wedge")).toHaveCount(1);

  const trio = picks[0];
  test.skip(!trio, "no weekly trio in the data");
  const ids = trio.picks.map((p) => p.cheese_id);
  await page.goto(`/cheese-census/?view=board&bsize=5&b=${ids.join(",")}`);
  // The reader's own board; a featured board without a photo draws itself too.
  const art = page.locator(".board-pane svg.board-art:not(.featured-card *)");
  await expect(page.locator(".featured-card svg.board-art").first()).toBeVisible();
  await expect(art).toBeVisible();
  // Three picks drawn, two places still marked out.
  await expect(art.locator("svg")).toHaveCount(3);
  await expect(art.locator("ellipse[stroke-dasharray]")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /as a picture/ })).toBeVisible();
});

test("the numbers page counts the census and opens the records", async ({ page }) => {
  await page.goto("/cheese-census/?view=numbers");
  const pane = page.locator(".numbers-pane");
  await expect(pane.getByRole("heading", { level: 2 })).toContainText("88 creameries");
  // One square per cheese: the squares add up to the headline count.
  const total = await pane.locator(".nb-unit-count").allInnerTexts();
  const sum = total.reduce((n, t) => n + Number(t.replace(/,/g, "")), 0);
  await expect(pane.locator(".nb-unit-grid rect")).toHaveCount(sum);

  await pane.getByRole("button", { name: /^Blue/ }).click();
  await expect(page).toHaveURL(/view=cheeses/);
  await expect(page).toHaveURL(/family=blue/);
});

test("the match quiz asks five questions and its link is the result", async ({ page }) => {
  await page.goto("/cheese-census/?view=cheeses");
  await page.getByRole("button", { name: /match quiz/ }).click();
  for (const answer of ["Mild and easy", "Sliced or melted", "Smoky or peppery", "Some heat", "A familiar favorite"]) {
    await page.getByRole("button", { name: answer, exact: true }).click();
  }
  await expect(page.getByRole("heading", { name: "Three cheeses for you" })).toBeVisible();
  await expect(page.locator(".quiz-result")).toHaveCount(3);
  await expect(page).toHaveURL(/view=quiz&quiz=0\.1\.3\.2\.0/);
  const names = await page.locator(".quiz-name").allTextContents();

  // The same link, opened cold, gives the same three.
  await page.goto("/cheese-census/?view=quiz&quiz=0.1.3.2.0");
  await expect(page.locator(".quiz-name")).toHaveText(names);

  // A result opens its record in the catalog.
  await page.locator(".quiz-result").first().click();
  await expect(page).toHaveURL(/view=cheeses#.+--.+/);
});


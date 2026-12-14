// The link-preview card (public/og.png, 1200×630): what a shared census link
// shows in Messages, Facebook or Slack. A curation tool, run by hand against
// a running preview of the production build:
//
//   npm run build; npm run preview -- --port 4175     (one terminal)
//   node scripts/og-card.mjs                           (another)
//
// It lifts the drawn board for the first featured board straight out of the
// app, so the card shows the census's own drawings and nothing else, and sets
// it beside the name and the standing subtitle. No counts: a figure on a
// cached preview card goes stale the day the data changes.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:4175/cheese-census/";
const out = fileURLToPath(new URL("../public/og.png", import.meta.url));
const boards = JSON.parse(
  readFileSync(new URL("../../build/boards.json", import.meta.url), "utf8"),
);
if (!boards.length) throw new Error("OG CARD FAILED: no featured board to draw");
const ids = boards[0].cheese_ids;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`${base}?view=board&bsize=${ids.length}&b=${ids.join(",")}`);
const art = page.locator(".board-pane svg.board-art").first();
await art.waitFor();
const svg = await art.evaluate((el) => el.outerHTML);
const fonts = await page.evaluate(
  () => document.querySelector('link[href*="fonts.googleapis.com/css2"]')?.outerHTML ?? "",
);
if (!fonts) throw new Error("OG CARD FAILED: the page's font link was not found");

await page.setContent(`<!doctype html><html><head>${fonts}<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; background: #f6f2e9; color: #1d2321;
         font-family: "Public Sans", sans-serif; display: grid;
         grid-template-columns: 500px 1fr; align-items: center; }
  body::before { content: ""; position: absolute; inset: 0 0 auto 0; height: 20px; background: #2b635b; }
  .words { padding: 0 0 0 72px; }
  .kicker { font-weight: 600; font-size: 22px; letter-spacing: 0.14em; text-transform: uppercase; color: #2b635b; }
  h1 { font-family: Fraunces, Georgia, serif; font-weight: 700; font-size: 92px; line-height: 0.98;
       margin: 18px 0 26px; font-variation-settings: "SOFT" 60; }
  p { font-size: 30px; line-height: 1.3; max-width: 13em; }
  .art { padding: 0 48px 0 8px; }
  .art svg { display: block; width: 100%; height: auto; }
</style></head><body>
  <div class="words">
    <div class="kicker">Wausau Pilot &amp; Review</div>
    <h1>The Cheese Census</h1>
    <p>A census of Wisconsin cheese, drawn and mapped.</p>
  </div>
  <div class="art">${svg}</div>
</body></html>`);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: out, type: "png" });
await browser.close();
console.log(`OK  ${out}`);

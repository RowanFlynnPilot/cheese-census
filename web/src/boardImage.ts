import { hasShareSheet, shareBase } from "./share";

/** The board as a picture a reader can post or text: the drawn board, the
 *  names and makers beneath it, and the census's own line. Built in the
 *  browser from what is already on the page — nothing is uploaded, and
 *  nothing in it is a photograph. */

export interface BoardLine {
  name: string;
  maker: string;
}

const W = 1200;
const PAD = 72;
const ROW = 62;

async function rasterise(svg: SVGSVGElement, width: number, height: number) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    new XMLSerializer().serializeToString(clone),
  )}`;
  await img.decode();
  return img;
}

const BOARD_TITLE = "My Wisconsin cheese board";
const fileName = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 4 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export async function boardImage(
  svg: SVGSVGElement,
  lines: BoardLine[],
  title = BOARD_TITLE,
): Promise<Blob> {
  const box = svg.viewBox.baseVal;
  const artW = W - PAD * 2 + 40;
  const artH = Math.round((artW * box.height) / box.width);
  const listTop = 250 + artH + 40;
  const H = listTop + lines.length * ROW + 150;

  // Canvas text falls back silently to a system face unless the web fonts
  // are in; ask for the exact faces used below and wait.
  await Promise.all(
    ["600 72px Fraunces", "600 34px Fraunces", "400 26px 'Public Sans'", "600 22px 'Public Sans'"].map(
      (f) => document.fonts.load(f),
    ),
  );
  const art = await rasterise(svg, artW, artH);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas");

  ctx.fillStyle = "#f6f2e9";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#2b635b";
  ctx.fillRect(0, 0, W, 18);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#2b635b";
  ctx.font = "600 22px 'Public Sans', sans-serif";
  if ("letterSpacing" in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = "3px";
  ctx.fillText("THE CHEESE CENSUS", PAD, 104);
  if ("letterSpacing" in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = "0px";

  ctx.fillStyle = "#1d2321";
  ctx.font = "600 72px Fraunces, Georgia, serif";
  ctx.fillText(title, PAD, 190);

  ctx.drawImage(art, PAD - 20, 236, artW, artH);

  lines.forEach((line, i) => {
    const y = listTop + i * ROW + 40;
    ctx.fillStyle = "#7c5f28";
    ctx.font = "600 34px Fraunces, Georgia, serif";
    ctx.fillText(String(i + 1), PAD, y);
    ctx.fillStyle = "#1d2321";
    // The name comes first: it gets the row, less a floor kept for the maker.
    const room = W - PAD - (PAD + 52);
    const name = fit(ctx, line.name, room - 242);
    ctx.fillText(name, PAD + 52, y);
    const x = PAD + 52 + ctx.measureText(name).width + 22;
    ctx.fillStyle = "#5b6663";
    ctx.font = "400 26px 'Public Sans', sans-serif";
    ctx.fillText(fit(ctx, line.maker, W - PAD - x), x, y);
  });

  const foot = H - 62;
  ctx.fillStyle = "#d8d2c4";
  ctx.fillRect(PAD, foot - 46, W - PAD * 2, 2);
  ctx.fillStyle = "#1d2321";
  ctx.font = "400 26px 'Public Sans', sans-serif";
  ctx.fillText("A census of Wisconsin cheese, from Wausau Pilot & Review", PAD, foot);
  ctx.fillStyle = "#5b6663";
  ctx.font = "400 22px 'Public Sans', sans-serif";
  ctx.fillText(
    `Drawn from the census record, not photographs · ${shareBase().replace(/^https?:\/\//, "").replace(/\/$/, "")}`,
    PAD,
    foot + 36,
  );

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png"),
  );
}

export type SaveResult = "shared" | "dismissed" | "saved" | "failed";

/** A phone hands the picture to its share sheet; anything else downloads it. */
export async function saveBoardImage(
  svg: SVGSVGElement,
  lines: BoardLine[],
  url: string,
  title = BOARD_TITLE,
): Promise<SaveResult> {
  let blob: Blob;
  try {
    blob = await boardImage(svg, lines, title);
  } catch {
    return "failed";
  }
  const file = new File([blob], `${fileName(title)}.png`, { type: "image/png" });
  if (hasShareSheet() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, url });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "dismissed";
    }
  }
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 4000);
  return "saved";
}

/** Click counts for "This week's three", the slot a local business buys.
 *
 *  Counting is on only in a build that names a Supabase project
 *  (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY); COUNTING says which, and
 *  the About panel discloses it from the same constant. Each call adds one to
 *  a daily total (supabase/trio_counts.sql): the request carries the trio's
 *  id, the event and a cheese id or placement, and nothing about the reader.
 *  No cookie, no stored id; hearts and boards never leave the browser. */

const URL_BASE = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || "").replace(/\/$/, "");
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || "";

export const COUNTING = URL_BASE !== "" && KEY !== "";

export type TrioEvent = "seen" | "pick" | "board" | "link";

/** "seen" is counted once per page load for each trio and placement. */
const seen = new Set<string>();

export function countTrio(trioId: string, event: TrioEvent, detail = ""): void {
  if (!COUNTING) return;
  if (event === "seen") {
    const key = `${trioId}|${detail}`;
    if (seen.has(key)) return;
    seen.add(key);
  }
  // keepalive lets the request outlive a tap that navigates away. A count
  // that fails is lost; it must never surface to the reader.
  void fetch(`${URL_BASE}/rest/v1/rpc/count_trio`, {
    method: "POST",
    keepalive: true,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json", apikey: KEY, Authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ trio: trioId, event, detail }),
  }).catch(() => undefined);
}

/** The business's own link, tagged so its own analytics can see the arrivals
 *  whether or not the census is counting. */
export function sponsorHref(href: string): string {
  const url = new URL(href);
  url.searchParams.set("utm_source", "wausaupilotandreview");
  url.searchParams.set("utm_medium", "sponsorship");
  url.searchParams.set("utm_campaign", "cheese-census-weekly-three");
  return url.toString();
}

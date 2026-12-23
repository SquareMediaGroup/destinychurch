// Destiny One — the sermon library (pure; no network). Sorts sermon videos
// and podcast episodes into series, which neither feed has a field for: they
// only show in the titles.
//
//   "JONAH 4 - When Your Emotions Are Out of Control"        → Jonah
//   "40 Days In The Word Week 5"                             → 40 Days In The Word
//   "Principle of Contentment (How To Enlarge My World 3)"   → How To Enlarge My World
//
// Only a name that at least two sermons share counts as a series.

import type { D1Episode, D1Library, D1LibraryVideo, D1Sermon } from "@destiny/shared";

const BRACKETS = /\(([^()]{3,}?)\s+\d{1,2}\)\s*$/;
const WEEK = /^(.{3,}?)[\s:,-]+(?:week|part|pt\.?|episode)\s*\d{1,2}\b/i;
const NUMBER = /^(.{3,}?)\s+\d{1,2}\s*(?:-|–|:|$)/;

const tidy = (s: string) => s.replace(/[\s:,–-]+$/, "").replace(/\s+/g, " ").trim();
const keyOf = (s: string) => tidy(s).toLowerCase().replace(/^the\s+/, "");
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : s);

function numbered(title: string): string | null {
  const m = BRACKETS.exec(title) ?? WEEK.exec(title) ?? NUMBER.exec(title);
  return m ? tidy(m[1]) : null;
}

/** title → series name, for the titles that belong to one. */
export function seriesOf(titles: readonly string[]): Map<string, string> {
  const names = new Map<string, { count: number; forms: Map<string, number> }>();
  for (const t of titles) {
    const name = numbered(t);
    if (!name) continue;
    const held = names.get(keyOf(name)) ?? { count: 0, forms: new Map<string, number>() };
    held.count++;
    const form = titleCase(name);
    held.forms.set(form, (held.forms.get(form) ?? 0) + 1);
    names.set(keyOf(name), held);
  }
  const series = [...names].filter(([, v]) => v.count >= 2).map(([key, v]) => ({ key, name: [...v.forms].sort((a, b) => b[1] - a[1])[0][0] }));
  const out = new Map<string, string>();
  for (const t of titles) {
    const own = numbered(t);
    const key = own ? keyOf(own) : null;
    const plain = keyOf(t);
    // An introduction or Q&A has no number: it starts with the series name.
    const hit = series.find((s) => s.key === key) ?? series.find((s) => plain === s.key || (plain.startsWith(`${s.key} `) && s.key.includes(" ")));
    if (hit) out.set(t, hit.name);
  }
  return out;
}

export function buildLibrary(videos: D1Sermon[], episodes: Omit<D1Episode, "series" | "videoId">[], episodeOf: ReadonlyMap<string, string>): D1Library {
  const series = seriesOf([...videos.map((v) => v.title), ...episodes.map((e) => e.title)]);
  // Newest video first, so an episode matched twice belongs to the newest.
  const videoOf = new Map<string, string>();
  for (const v of videos) {
    const ep = episodeOf.get(v.id);
    if (ep && !videoOf.has(ep)) videoOf.set(ep, v.id);
  }
  return {
    videos: videos.map((v): D1LibraryVideo => {
      const ep = episodeOf.get(v.id);
      return { ...v, series: series.get(v.title) ?? null, episodeId: ep && videoOf.get(ep) === v.id ? ep : null };
    }),
    episodes: episodes.map((e) => ({ ...e, series: series.get(e.title) ?? null, videoId: videoOf.get(e.id) ?? null })),
  };
}

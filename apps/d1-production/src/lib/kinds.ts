// How each kind of item looks, and its name without the clutter.

import type { IconName } from "../icons.tsx";
import type { Item } from "./types.ts";

export interface Kind {
  colour: string;
  ink: string;
  icon: IconName;
}
const LIGHT = "#ffffff";
const DARK = "#141415";
const KINDS: [RegExp, Kind][] = [
  [/^(pre|post|after)[ -]?service/i, { colour: "#4c4c53", ink: LIGHT, icon: "wait" }],
  [/song|worship|music|carol/i, { colour: "#2f6db5", ink: LIGHT, icon: "song" }],
  [/video|film/i, { colour: "#6a55c8", ink: LIGHT, icon: "play" }],
  [/talk|sermon|preach|message/i, { colour: "#157c84", ink: LIGHT, icon: "chat" }],
  [/reading|scripture|bible/i, { colour: "#a7b9ce", ink: DARK, icon: "book" }],
  [/pray/i, { colour: "#bba8ea", ink: DARK, icon: "hand" }],
  [/welcome/i, { colour: "#eda6cc", ink: DARK, icon: "people" }],
  [/^mc$|host/i, { colour: "#a8408f", ink: LIGHT, icon: "mic" }],
];
const OTHER: Kind = { colour: "#686870", ink: LIGHT, icon: "list" };
export const kindOf = (i: Pick<Item, "kind">): Kind => KINDS.find(([r]) => r.test(i.kind))?.[1] ?? OTHER;

const KEY = /\s+[-–]\s*([A-G][b#♭♯]?m?)$/;
/** "Carol: O Holy Night (Someone) - F" → "O Holy Night" and "F". The full name stays everywhere else. */
export function tidy(name: string): { name: string; key: string | null } {
  const key = KEY.exec(name)?.[1] ?? null;
  const short = name.replace(KEY, "").replace(/^(item|carol|song|prayer item|transition|video)\s*:\s*/i, "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  return { name: short || name, key };
}

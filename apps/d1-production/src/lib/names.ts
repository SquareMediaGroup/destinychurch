// Whether a plan item and something in ProPresenter are the same. As in
// crates/engine/src/gear.rs: change both.

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).join(" ");

/** "Carol: O Holy Night (Someone) - F" and "O Holy Night" are the same song. */
export function sameName(plan: string, other: string): boolean {
  let cut = plan.split(" - ")[0]!.split("(")[0]!;
  const colon = cut.indexOf(":");
  if (colon >= 0 && colon <= 12 && !/\d/.test(cut.slice(0, colon))) cut = cut.slice(colon + 1);
  const a = plain(cut);
  return !!a && (a === plain(other.split("(")[0]!) || plain(plan) === plain(other));
}

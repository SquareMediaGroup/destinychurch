// Whether a plan item and something in ProPresenter are the same. As in
// crates/engine/src/gear.rs: change both.

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").split(/\s+/).filter(Boolean).join(" ");

/** "Carol: O Holy Night (Someone) - F" and "O Holy Night" are the same song. Brackets are only ignored when one side has none. */
export function sameName(plan: string, other: string): boolean {
  const parts = (s: string) => {
    const open = s.indexOf("(");
    return open < 0 ? [plain(s), ""] : [plain(s.slice(0, open)), plain(s.slice(open + 1).split(")")[0]!)];
  };
  let cut = plan.split(" - ")[0]!;
  const colon = cut.indexOf(":");
  if (colon >= 0 && colon <= 12 && !/[\d(]/.test(cut.slice(0, colon))) cut = cut.slice(colon + 1);
  const [a, note] = parts(cut);
  const [b, otherNote] = parts(other);
  return (!!plain(plan) && plain(plan) === plain(other)) || (!!a && a === b && (note === otherNote || !note || !otherNote));
}

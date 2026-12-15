import { test, expect } from "@playwright/test";
import { CLOCK_AFTER_MS, answeredMark, clockDelay, isReadByAll, laterMark } from "../../apps/destiny-one/src/lib/sendStatus";

test.describe("the clock on a slow message", () => {
  const at = (ms: number) => new Date(ms).toISOString();
  test("waits about a second, so a normal send never flickers", () => {
    expect(clockDelay(at(10_000), 10_000)).toBe(CLOCK_AFTER_MS);
    expect(clockDelay(at(10_000), 10_400)).toBe(600);
  });
  test("shows at once for one that has waited already (scrolled away and back, or a retry)", () => {
    expect(clockDelay(at(10_000), 60_000)).toBe(0);
  });
  test("a changed phone clock can't hold it back for longer", () => {
    expect(clockDelay(at(90_000), 10_000)).toBe(CLOCK_AFTER_MS);
  });
});

test.describe("orange ticks", () => {
  const mark = { from: 10, to: 20 };
  const mine = (id: number) => ({ id, mine: true });
  test("from the first to the last message everyone has read", () => {
    expect([9, 10, 20, 21].map((id) => isReadByAll(mine(id), mark, true))).toEqual([false, true, true, false]);
  });
  test("never on other people's, unsent ones, with receipts off, or with no mark", () => {
    expect(isReadByAll({ id: 15, mine: false }, mark, true)).toBe(false);
    expect(isReadByAll(mine(-1), mark, true)).toBe(false);
    expect(isReadByAll(mine(15), mark, false)).toBe(false);
    expect(isReadByAll(mine(15), null, true)).toBe(false);
  });
  test("an older answer arriving late doesn't turn them grey again", () => {
    expect(laterMark({ from: 1, to: 20 }, { from: 1, to: 12 }).to).toBe(20);
    expect(laterMark({ from: 1, to: 12 }, { from: 1, to: 20 }).to).toBe(20);
    expect(laterMark(null, mark)).toEqual(mark);
  });
  test("DestinyAI has read what it has answered, and nothing after", () => {
    const chat = [{ id: 3, mine: true }, { id: 4, mine: false }, { id: 6, mine: true }, { id: -1, mine: true }];
    expect(answeredMark(chat)).toEqual({ from: 1, to: 4 });
    expect(answeredMark([{ id: 3, mine: true }])).toBeNull();
  });
});

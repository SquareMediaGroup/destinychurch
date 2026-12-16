import { test, expect } from "@playwright/test";
import { entriesFor, groupByDay, weekStart, addDays, dayKey } from "../../lib/adminSchedule";

const row = (over: Partial<Parameters<typeof entriesFor>[1][number]> = {}) => ({
  id: 1,
  title: "Carols",
  href: "/admin/posts?open=1",
  active: true,
  starts_at: null,
  ends_at: null,
  ...over,
});

test("weeks start on Monday", () => {
  // 3 December 2026 is a Thursday.
  expect(dayKey(weekStart(new Date(2026, 11, 3, 15)))).toBe("2026-11-30");
  // A Sunday belongs to the week that started six days before.
  expect(dayKey(weekStart(new Date(2026, 11, 6)))).toBe("2026-11-30");
  expect(dayKey(weekStart(new Date(2026, 11, 7)))).toBe("2026-12-07");
});

test("both edges of a window become entries, only inside the range", () => {
  const from = new Date(2026, 10, 30);
  const to = addDays(from, 7);
  const entries = entriesFor(
    "post",
    [
      row({ starts_at: new Date(2026, 11, 2, 9).toISOString(), ends_at: new Date(2026, 11, 9).toISOString() }),
      row({ id: 2, starts_at: new Date(2026, 11, 5, 18).toISOString(), active: false }),
    ],
    from,
    to,
  );
  expect(entries.map((e) => e.key)).toEqual(["post:1:starts", "post:2:starts"]);
  expect(entries[1].inactive).toBe(true);
});

test("entries are grouped into seven days, in time order", () => {
  const start = new Date(2026, 10, 30);
  const entries = entriesFor(
    "banner",
    [
      row({ id: "b", starts_at: new Date(2026, 11, 3, 18).toISOString(), ends_at: new Date(2026, 11, 3, 10).toISOString() }),
    ],
    start,
    addDays(start, 7),
  );
  const days = groupByDay(start, entries);
  expect(days).toHaveLength(7);
  const thursday = days.find((d) => d.key === "2026-12-03")!;
  expect(thursday.entries.map((e) => e.edge)).toEqual(["ends", "starts"]);
});

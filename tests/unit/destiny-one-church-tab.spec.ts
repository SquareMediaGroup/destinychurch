import { test, expect } from "@playwright/test";
import { clock12, membershipsOf, sortGroups, toGroup } from "../../lib/destinyOne/connectGroups";
import { buildLibrary, seriesOf } from "../../lib/destinyOne/library";
import { awayFrom, clashesWith, datesFor, londonInstant, type RotaWeekRaw } from "../../lib/destinyOne/rota";
import { D1_FORMS } from "../../packages/shared/src/destinyOne/types";
import { awaySchema, requestSchema } from "../../lib/destinyOne/schemas";
import { isSignedUp, onSale } from "../../lib/destinyOne/tickets";

/** The Church tab, 0.23: dates away, Connect Groups, tickets and the sermon library. */

test.describe("dates away", () => {
  test("a day away is a whole UK day, in winter and in summer time", () => {
    expect(londonInstant("2026-12-27", "00:00:00")).toBe("2026-12-27T00:00:00Z");
    expect(londonInstant("2027-07-04", "00:00:00")).toBe("2027-07-03T23:00:00Z");
    expect(londonInstant("2027-07-04", "23:59:59")).toBe("2027-07-04T22:59:59Z");
    // The day the clocks go forward (28 March 2027) starts in GMT and ends in BST.
    expect(londonInstant("2027-03-28", "00:00:00")).toBe("2027-03-28T00:00:00Z");
    expect(londonInstant("2027-03-28", "23:59:59")).toBe("2027-03-28T22:59:59Z");
  });

  test("reads back the days that were saved, and leaves out ones that are over", () => {
    const raw = [
      { id: 2, starts_at: "2027-07-03T23:00:00Z", ends_at: "2027-07-18T22:59:59Z", description: "Holiday" },
      { id: 1, starts_at: "2026-12-27T00:00:00Z", ends_at: "2026-12-27T23:59:59Z", description: null },
      { id: 3, starts_at: "2026-12-01T00:00:00Z", ends_at: "2026-12-02T23:59:59Z" },
      { id: 4, starts_at: "nonsense" },
    ];
    expect(awayFrom(raw, "2026-12-23")).toEqual([
      { id: 1, from: "2026-12-27", to: "2026-12-27", note: null },
      { id: 2, from: "2027-07-04", to: "2027-07-18", note: "Holiday" },
    ]);
  });

  test("warns about rota dates inside the stretch, ends included", () => {
    const dates = ["2026-12-27", "2027-01-03", "2027-01-10"].map((date) => ({ date }));
    expect(clashesWith(dates, { from: "2026-12-27", to: "2027-01-03" })).toEqual([{ date: "2026-12-27" }, { date: "2027-01-03" }]);
    expect(clashesWith(dates, { from: "2026-12-28", to: "2027-01-02" })).toEqual([]);
  });

  test("lists every date I'm on, checklist or not, without ones I turned down", () => {
    const me = { type: "addressbook_contact", id: 5 };
    const raw: RotaWeekRaw = {
      dates: [
        { id: 1, rota_id: 10, serving_at: "2027-01-10T09:45:00Z" },
        { id: 2, rota_id: 10, serving_at: "2026-12-27T09:45:00Z" },
        { id: 3, rota_id: 10, serving_at: "2027-01-17T09:45:00Z" },
      ],
      rotas: [{ id: 10, name: "Sunday", ministry_id: 100 }],
      ministries: [{ id: 100, name: "Production" }],
      roles: [{ id: 1000, name: "Sound" }],
      servings: [
        { date_id: 1, rota_id: 10, role_ids: [], status: "pending", person: me },
        { date_id: 2, rota_id: 10, role_ids: [1000], status: "accepted", person: me },
        { date_id: 3, rota_id: 10, role_ids: [1000], status: "declined", person: me },
        { date_id: 1, rota_id: 10, role_ids: [], status: "accepted", person: { type: "children_child", id: 5 } },
      ],
    };
    expect(datesFor(raw, { contactId: 5, childId: null }, "2026-12-23").map((d) => [d.date, d.team, d.role])).toEqual([
      ["2026-12-27", "Production", "Sound"],
      ["2027-01-10", "Production", null],
    ]);
    expect(datesFor(raw, { contactId: null, childId: null }, "2026-12-23")).toEqual([]);
  });

  test("refuses dates that don't exist or run backwards", () => {
    expect(awaySchema.safeParse({ from: "2027-02-30", to: "2027-03-01" }).success).toBe(false);
    expect(awaySchema.safeParse({ from: "2027-03-02", to: "2027-03-01" }).success).toBe(false);
    expect(awaySchema.safeParse({ from: "2027-03-01", to: "2027-03-01" }).success).toBe(true);
  });
});

test.describe("Connect Groups", () => {
  // Shaped like the real feed: most groups say "online" only because no address is set.
  const base = { id: 29, name: "Emu's Group", day: "1", time: "19:30", frequency: "weekly", no_members: 12, signup_full: false, signup_enabled: true, embed_signup: true, signup_capacity: null, location: { type: "online", name: "", url: null, address: "12 A Street" }, images: [], description: "" };

  test("doesn't call a group online, or make up spaces, when ChurchSuite doesn't really say", () => {
    expect(toGroup(base, null)).toMatchObject({ when: "Mondays, 7:30pm", timeOfDay: "evening", online: false, area: null, spaces: null, open: true, full: false, description: null });
    expect(JSON.stringify(toGroup(base, null))).not.toContain("A Street");
  });

  test("online with a link is online; a limit gives spaces, and none left is full", () => {
    expect(toGroup({ ...base, location: { type: "online", name: "", url: "https://zoom.us/j/1" } }, null)?.online).toBe(true);
    expect(toGroup({ ...base, signup_capacity: 16 }, null)).toMatchObject({ spaces: 4, open: true });
    expect(toGroup({ ...base, signup_capacity: 12 }, null)).toMatchObject({ spaces: 0, full: true, open: false });
  });

  test("copes with a missing day or time", () => {
    expect(toGroup({ ...base, day: null }, null)?.when).toBe("7:30pm");
    expect(toGroup({ ...base, day: null, time: null }, null)).toMatchObject({ when: null, timeOfDay: null });
    expect(toGroup({ ...base, time: "10:30", frequency: "monthly" }, null)).toMatchObject({ when: "Mondays, 10:30am, once a month", timeOfDay: "daytime" });
    expect(clock12("12:05")).toBe("12:05pm");
  });

  test("my groups come first, then open ones; people who left aren't members", () => {
    const mine = membershipsOf([{ id: 1, group_id: 8, status: "active" }, { id: 2, group_id: 9, status: "inactive" }, { id: 3, group_id: 10, status: "pending" }]);
    expect([...mine.keys()]).toEqual([8, 10]);
    const g = (id: number, name: string, open: boolean, m: "active" | null) => toGroup({ ...base, id, name, signup_enabled: open, embed_signup: open }, m)!;
    expect(sortGroups([g(1, "A", false, null), g(2, "B", true, null), g(3, "C", false, "active")]).map((x) => x.name)).toEqual(["C", "B", "A"]);
  });
});

test.describe("tickets", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  test("shows what can be bought now", () => {
    const list = onSale(
      [
        { id: 2, name: "Adult", price: 500, num_remaining: 0, order: 2, ends_at: "2026-12-24T23:59:00Z" },
        { id: 1, name: "Child", price: 0, num_remaining: null, order: 1 },
        { id: 3, name: "Staff", price: 0, hidden: true },
        { id: 4, name: "Early bird", price: 300, ends_at: "2026-12-01T00:00:00Z" },
      ],
      now,
    );
    expect(list.map((t) => [t.name, t.price, t.remaining])).toEqual([["Child", 0, null], ["Adult", 500, 0]]);
  });
  test("only counts my own sign-up", () => {
    expect(isSignedUp([{ contact_id: 5 }], { contactId: 5, childId: null })).toBe(true);
    expect(isSignedUp([{ contact_id: null, child_id: null }, { contact_id: 6 }], { contactId: null, childId: null })).toBe(false);
  });
});

test.describe("sermon library", () => {
  test("finds series in real titles", () => {
    const titles = [
      "JONAH 4 - When Your Emotions Are Out of Control",
      "JONAH 1 - The direction you don't want",
      "40 Days In The Word Week 5",
      "40 Days In The Word Week 4 - How To Study A Bible Passage",
      "40 Days in The Word Intro - Build My Life On The Bible",
      "At The Movies 2-The Anatomy of a Disaster",
      "At The Movies 6 - Love Transforms Us",
      "Principle of Contentment (How To Enlarge My World 3)",
      "How To Enlarge My World 7 - Where Best To Invest",
      "How To Enlarge My World - Q & A",
      "The power of Prayer 2- Audacious Prayer",
      "Power Of Prayer 3 - Always Pray",
      "Baptism Sunday - Feb 26",
      "Nativity Service 2026",
      "The Good Samaritan",
    ];
    const s = seriesOf(titles);
    expect(s.get(titles[0])).toBe("Jonah");
    expect(s.get(titles[4])).toBe("40 Days In The Word");
    expect(s.get(titles[5])).toBe("At The Movies");
    expect(s.get(titles[7])).toBe("How To Enlarge My World");
    expect(s.get(titles[9])).toBe("How To Enlarge My World");
    expect(s.get(titles[10])).toBe(s.get(titles[11]));
    for (const t of titles.slice(12)) expect(s.has(t), t).toBe(false);
  });

  test("an episode belongs to one video, and either half can be missing", () => {
    const video = (id: string) => ({ id, title: id, speaker: null, thumbnailUrl: "", publishedAt: "", durationSeconds: 1 });
    const episode = { id: "e", title: "E", speaker: null, audioUrl: "", imageUrl: null, publishedAt: "", durationSeconds: 1 };
    const lib = buildLibrary([video("new"), video("old")], [episode], new Map([["new", "e"], ["old", "e"]]));
    expect(lib.videos.map((v) => v.episodeId)).toEqual(["e", null]);
    expect(lib.episodes[0].videoId).toBe("new");
    expect(buildLibrary([], [episode], new Map()).episodes).toHaveLength(1);
  });
});

test("only messages with no ChurchSuite form go to the office", () => {
  expect(requestSchema.safeParse({ kind: "contact", message: "Hello" }).success).toBe(true);
  // These have a ChurchSuite form, so nothing private is emailed.
  for (const kind of ["prayer", "baptism", "refund"]) expect(requestSchema.safeParse({ kind }).success).toBe(false);
  for (const url of Object.values(D1_FORMS)) expect(url).toMatch(/^https:\/\/destinytees\.churchsuite\.com\/forms\/[a-z0-9]+$/);
});

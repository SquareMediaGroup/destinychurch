import { test, expect } from "@playwright/test";
import { londonDate, servingDays, type RotaWeekRaw } from "../../lib/destinyOne/rota";
import { arrangementIds, isOver, plainText, planItems, planSongs, planSummaries, toArrangement } from "../../lib/destinyOne/servicePlan";

/**
 * Service plans from ChurchSuite Planning. The rota decides who can open one,
 * so servingDays is what keeps a plan to the people serving. Records are
 * shaped like ChurchSuite API v2's Planning spec.
 */

const plan = (id: number, date: string, over: object = {}) => ({ id, name: "Sunday Service", date, time: "11:00:00", status: "published", ...over });

const RAW_SONG = {
  id: 157,
  name: "Abide With Me",
  artist: "Henry Francis Lyte",
  key: "G",
  scale: "major",
  tempo: 76,
  meter: "3/4",
  chart: "VERSE 1: words that must not reach the app",
  spotify: { url: "https://open.spotify.com/track/47xHJQGerfD3QjcnsAuw3N", artist_names: ["Someone"] },
};

const ITEMS = [
  { id: 3, type: "item", name: "Notices", order: 3, duration: 20, time_start: "11:25:00", comment: "<p>Two notices &amp; a video</p>", notes: null, people: null, settings: null, arrangement_id: null },
  {
    id: 1,
    type: "song",
    name: "Abide With Me",
    order: 1,
    duration: 300,
    time_start: "11:00:00",
    comment: null,
    arrangement_id: 157,
    settings: { key: "E", scale: "minor", tempo: null, meter: "4/4" },
    notes: [
      { name: "Lights", note: "Low to start" },
      { name: "Sound", note: "Lectern mic off" },
      { name: "Band", note: " " },
    ],
    people: [{ first_name: "Mel", last_name: "Wright", type: "addressbook_contact", id: 12 }],
  },
];

test.describe("which plans", () => {
  test("published ones in the window only, soonest first", () => {
    const raw = [plan(2, "2026-12-27", { time: "18:00:00" }), plan(1, "2026-12-27"), plan(3, "2026-12-27", { status: "draft" }), plan(4, "2027-01-03"), plan(5, "2026-12-20"), { nonsense: true }];
    expect(planSummaries(raw, "2026-12-22", "2026-12-28")).toEqual([
      { id: 1, name: "Sunday Service", date: "2026-12-27", time: "11:00" },
      { id: 2, name: "Sunday Service", date: "2026-12-27", time: "18:00" },
    ]);
  });

  test("a service is over two hours after it starts, never before", () => {
    const p = { date: "2026-12-27", time: "11:00" };
    expect(isOver(p, "2026-12-28", "00:01")).toBe(true);
    expect(isOver(p, "2026-12-26", "23:59")).toBe(false);
    expect(isOver(p, "2026-12-27", "12:59")).toBe(false);
    expect(isOver(p, "2026-12-27", "13:00")).toBe(true);
    expect(isOver({ ...p, time: "" }, "2026-12-27", "23:00")).toBe(false);
  });
});

test.describe("who can open a plan", () => {
  const rota: RotaWeekRaw = {
    dates: [{ id: 1, rota_id: 10, serving_at: "2026-12-27T09:45:00Z" }],
    rotas: [{ id: 10, name: "Sunday Tech", ministry_id: 100 }],
    ministries: [{ id: 100, name: "Production" }],
    roles: [{ id: 1000, name: "Sound" }],
    servings: [
      { id: 1, date_id: 1, rota_id: 10, role_ids: [1000], status: null, person: { type: "addressbook_contact", id: 5, first_name: "A" } },
      { id: 2, date_id: 1, rota_id: 10, role_ids: [1000], status: "declined", person: { type: "addressbook_contact", id: 6, first_name: "B" } },
    ],
  };

  test("people on the rota that day, with or without a checklist, and what they're on", () => {
    const days = servingDays(rota, { contactId: 5, childId: null });
    expect([...days.keys()]).toEqual([londonDate("2026-12-27T09:45:00Z")]);
    expect([...days.get("2026-12-27")!].sort()).toEqual(["production", "sound", "sunday tech"]);
  });

  test("not people who declined, aren't on it, aren't linked, or share an id with a child record", () => {
    expect(servingDays(rota, { contactId: 6, childId: null }).size).toBe(0);
    expect(servingDays(rota, { contactId: 99, childId: null }).size).toBe(0);
    expect(servingDays(rota, { contactId: null, childId: null }).size).toBe(0);
    expect(servingDays(rota, { contactId: null, childId: 5 }).size).toBe(0);
  });
});

test.describe("what a plan shows", () => {
  const arrangements = new Map([[157, toArrangement(RAW_SONG)]]);

  test("running order, this week's key over the song's own, my team's notes marked, first names only", () => {
    const items = planItems(ITEMS, arrangements, new Set(["sound"]));
    expect(items.map((i) => i.id)).toEqual([1, 3]);
    expect(items[0]).toEqual({
      id: 1,
      name: "Abide With Me",
      time: "11:00",
      minutes: 5,
      comment: null,
      people: ["Mel"],
      notes: [
        { team: "Lights", note: "Low to start", mine: false },
        { team: "Sound", note: "Lectern mic off", mine: true },
      ],
      song: { artist: "Henry Francis Lyte", key: "Em", tempo: 76, meter: "4/4", spotifyUrl: RAW_SONG.spotify.url },
    });
    expect(items[1]).toMatchObject({ comment: "Two notices & a video", minutes: 1, song: null, people: [], notes: [] });
  });

  test("lyrics, chords and surnames never leave the server", () => {
    const sent = JSON.stringify([planItems(ITEMS, arrangements, new Set()), planSongs(ITEMS, arrangements)]);
    expect(sent).not.toContain("must not reach");
    expect(sent).not.toContain("Wright");
  });

  test("a song that couldn't be looked up still shows", () => {
    expect(arrangementIds(ITEMS)).toEqual([157]);
    expect(planItems(ITEMS, new Map(), new Set())[0].song).toEqual({ artist: null, key: "Em", tempo: null, meter: "4/4", spotifyUrl: null });
    expect(planSongs(ITEMS, new Map())).toEqual([{ name: "Abide With Me", artist: null, spotifyUrl: null }]);
  });

  test("only real Spotify links are passed on", () => {
    for (const url of ["javascript:alert(1)", "http://open.spotify.com/track/1", "https://open.spotify.com.evil.com/track/1", "nope", null]) {
      expect(toArrangement({ ...RAW_SONG, spotify: { url } }).spotifyUrl).toBeNull();
    }
  });

  test("tags come out of notes", () => {
    expect(plainText("<p>One</p><p>Two<br>Three</p>")).toBe("One\nTwo\nThree");
    expect(plainText(null)).toBe("");
  });
});

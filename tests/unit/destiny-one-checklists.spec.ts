import { test, expect } from "@playwright/test";
import { emailRows, readPhases, score, serviceDay } from "../../lib/destinyOne/checklists";
import { londonDate, matchChecklist, servingWithFor, slotsFor, type ChecklistMatcher, type RotaWeekRaw } from "../../lib/destinyOne/rota";
import { checklistSubmitSchema, checklistEditSchema } from "../../lib/destinyOne/schemas";

/**
 * Serving-team checklists (Church tab, design B). The rota matching decides
 * who sees "You're serving today"; the scoring decides what the leaders'
 * email says wasn't done. Both are pure, so they're tested with plain objects
 * shaped like ChurchSuite API v2's rota records.
 */

const CHECKLISTS: ChecklistMatcher[] = [
  { slug: "sound", name: "Sound", teamName: "Tech Team", rotaMatch: ["Sound"] },
  { slug: "lights", name: "Lights", teamName: "Tech Team", rotaMatch: ["Lights", "Lighting"] },
  { slug: "tots", name: "Tots", teamName: "Kids Church", rotaMatch: ["Tots"] },
];

// Sunday 20 December 2026, 09:00 UK (GMT, so 09:00Z).
const SUNDAY = "2026-12-20T09:00:00Z";

const week: RotaWeekRaw = {
  dates: [
    { id: 1, rota_id: 10, serving_at: SUNDAY },
    { id: 2, rota_id: 20, serving_at: "2026-12-20T10:00:00Z" },
    { id: 3, rota_id: 10, serving_at: "2026-12-13T09:00:00Z" },
  ],
  rotas: [
    { id: 10, name: "Sunday Tech", ministry_id: 100 },
    { id: 20, name: "Sunday Kids", ministry_id: 200 },
  ],
  ministries: [
    { id: 100, name: "Tech Team" },
    { id: 200, name: "Tots" },
  ],
  roles: [
    { id: 1000, name: "Sound" },
    { id: 1001, name: "Lighting" },
  ],
  servings: [
    { id: 1, date_id: 1, rota_id: 10, role_ids: [1000], status: "accepted", person: { type: "addressbook_contact", id: 5, first_name: "Kai", last_name: "M" } },
    { id: 2, date_id: 1, rota_id: 10, role_ids: [1001], status: null, person: { type: "addressbook_contact", id: 6, first_name: "Bernard", last_name: "B" } },
    { id: 3, date_id: 1, rota_id: 10, role_ids: [1000], status: "declined", person: { type: "addressbook_contact", id: 7, first_name: "Declan", last_name: "D" } },
    { id: 4, date_id: 2, rota_id: 20, role_ids: [], status: "pending", person: { type: "children_child", id: 9, first_name: "Ade", last_name: "A" } },
    { id: 5, date_id: 3, rota_id: 10, role_ids: [1000], status: "accepted", person: { type: "addressbook_contact", id: 5, first_name: "Kai", last_name: "M" } },
  ],
};

test.describe("rota → You're serving today", () => {
  test("matches on the role first, then the rota, then the ministry", () => {
    expect(matchChecklist({ roles: ["Sound"], rota: "Sunday Tech", ministry: "Tech Team" }, CHECKLISTS)?.slug).toBe("sound");
    expect(matchChecklist({ roles: ["lighting "], rota: "", ministry: "" }, CHECKLISTS)?.slug).toBe("lights");
    expect(matchChecklist({ roles: [], rota: "Sunday Kids", ministry: "Tots" }, CHECKLISTS)?.slug).toBe("tots");
    expect(matchChecklist({ roles: ["Drums"], rota: "Band", ministry: "Worship" }, CHECKLISTS)).toBeNull();
  });

  test("gives me my slot, with who else is on (not anyone who declined), and drops past days", () => {
    const slots = slotsFor(week, { contactId: 5, childId: null }, CHECKLISTS, "2026-12-17");
    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({ checklistSlug: "sound", serviceDate: "2026-12-20", role: "Sound", teamName: "Tech Team" });
    expect(slots[0].with).toEqual([{ firstName: "Bernard", role: "Lighting" }]);
  });

  test("a child on a ministry with no roles gets that ministry's checklist", () => {
    const slots = slotsFor(week, { contactId: null, childId: 9 }, CHECKLISTS, "2026-12-17");
    expect(slots.map((s) => s.checklistSlug)).toEqual(["tots"]);
  });

  test("no ChurchSuite link, no slots", () => {
    expect(slotsFor(week, { contactId: null, childId: null }, CHECKLISTS, "2026-12-17")).toEqual([]);
  });

  test("serving with: my team when I'm on it, else whoever is on that checklist", () => {
    expect(servingWithFor(week, { contactId: 5, childId: null }, CHECKLISTS[0], "2026-12-20", CHECKLISTS)).toEqual(["Bernard"]);
    expect(servingWithFor(week, { contactId: 99, childId: null }, CHECKLISTS[1], "2026-12-20", CHECKLISTS)).toEqual(["Bernard"]);
  });

  test("the service day is the UK date, not UTC's", () => {
    expect(londonDate("2026-07-04T23:30:00Z")).toBe("2026-07-05");
    expect(londonDate("2026-12-20T23:30:00Z")).toBe("2026-12-20");
  });
});

test.describe("checklist scoring and email", () => {
  const phases = readPhases([
    { name: "Before the service", items: ["Turn on the desk", "Do a sound check"] },
    { name: "After the service", items: ["Dust cover on"] },
    { name: "", items: ["no name, dropped"] },
    "junk",
  ]);

  test("reads stored phases defensively", () => {
    expect(phases.map((p) => p.name)).toEqual(["Before the service", "After the service"]);
  });

  test("splits done and not done, ignoring ticks for tasks it no longer has", () => {
    expect(score(phases, ["Do a sound check", "Removed since"])).toEqual({ done: ["Do a sound check"], notDone: ["Turn on the desk", "Dust cover on"] });
  });

  test("the email lists what wasn't done and every number asked for", () => {
    const rows = emailRows({
      checklistName: "Stewards",
      teamName: "Host Team",
      memberName: "Sam",
      serviceDate: "2026-12-20",
      done: ["a"],
      notDone: ["Lock the gates"],
      counts: { Attendance: 212 },
      countLabels: ["Attendance"],
      servedWith: ["Bernard"],
    });
    expect(rows).toContainEqual(["Service", serviceDay("2026-12-20")]);
    expect(serviceDay("2026-12-20")).toBe("Sunday 20 December 2026");
    expect(rows).toContainEqual(["Done", "1 of 2"]);
    expect(rows).toContainEqual(["Not done", "- Lock the gates"]);
    expect(rows).toContainEqual(["Attendance", "212"]);
    expect(rows).toContainEqual(["Serving with them", "Bernard"]);
  });
});

test.describe("checklist schemas", () => {
  test("a send needs a real date and whole, non-negative numbers", () => {
    const ok = { serviceDate: "2026-12-20", done: [], counts: { Attendance: 3 }, servedWith: [] };
    expect(checklistSubmitSchema.safeParse(ok).success).toBe(true);
    expect(checklistSubmitSchema.safeParse({ ...ok, serviceDate: "20/12/2026" }).success).toBe(false);
    expect(checklistSubmitSchema.safeParse({ ...ok, counts: { Attendance: -1 } }).success).toBe(false);
    expect(checklistSubmitSchema.safeParse({ ...ok, counts: { Attendance: 2.5 } }).success).toBe(false);
  });

  test("an edited checklist needs a part with a task", () => {
    const base = { slug: "sound", teamSlug: "tech", name: "Sound", phases: [{ name: "Before", items: ["One"] }] };
    expect(checklistEditSchema.safeParse(base).success).toBe(true);
    expect(checklistEditSchema.safeParse({ ...base, phases: [] }).success).toBe(false);
    expect(checklistEditSchema.safeParse({ ...base, slug: "Has Spaces" }).success).toBe(false);
  });
});

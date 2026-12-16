import { test, expect } from "@playwright/test";
import { canSeeRsvpNames } from "@destiny/shared";
import { adminSettingsSchema, rsvpSchema } from "@/lib/destinyOne/schemas";

// RSVPs on church events and the DestinyAI switch (decided 2026-11-30).

test("only active adult leaders can see who is going", () => {
  expect(canSeeRsvpNames({ status: "active", isAdult: true, roles: ["cg_leader"] })).toBe(true);
  expect(canSeeRsvpNames({ status: "active", isAdult: true, roles: [] })).toBe(false);
  // A young leader (if one were ever given a role) still sees counts only.
  expect(canSeeRsvpNames({ status: "active", isAdult: false, roles: ["cg_leader"] })).toBe(false);
  expect(canSeeRsvpNames({ status: "suspended", isAdult: true, roles: ["senior_leader"] })).toBe(false);
});

test("an RSVP is going, maybe, or null to take it back", () => {
  const base = { seriesKey: "123", slug: "carols", startsAt: "2026-12-20T18:00:00+00:00" };
  expect(rsvpSchema.safeParse({ ...base, status: "going" }).success).toBe(true);
  expect(rsvpSchema.safeParse({ ...base, status: "maybe" }).success).toBe(true);
  expect(rsvpSchema.safeParse({ ...base, status: null }).success).toBe(true);
  expect(rsvpSchema.safeParse({ ...base, status: "not going" }).success).toBe(false);
  expect(rsvpSchema.safeParse({ ...base, startsAt: "next Sunday", status: "going" }).success).toBe(false);
  expect(rsvpSchema.safeParse({ ...base, seriesKey: "", status: "going" }).success).toBe(false);
});

test("the admin settings accept the DestinyAI switch", () => {
  const parsed = adminSettingsSchema.safeParse({ assistantEnabled: false });
  expect(parsed.success && parsed.data.assistantEnabled).toBe(false);
  expect(adminSettingsSchema.safeParse({ assistantEnabled: "off" }).success).toBe(false);
});

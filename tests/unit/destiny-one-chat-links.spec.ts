import { test, expect } from "@playwright/test";
import { chatPurpose } from "../../apps/destiny-one/src/lib/format";
import { adminGroupSchema, createGroupSchema, ministrySchema, updateGroupSchema } from "../../lib/destinyOne/schemas";

/** Chats linked to Connect Groups and ministries (0.23.1). Who may join is tested in tests/sql/destiny-one-chat-links.sql. */

const MINISTRY = "10000000-0000-4000-8000-00000000000a";

test("a chat can be linked to a ministry, a Connect Group or nothing", () => {
  expect(updateGroupSchema.parse({ link: { kind: "ministry", id: MINISTRY } }).link).toEqual({ kind: "ministry", id: MINISTRY });
  expect(updateGroupSchema.parse({ link: { kind: "connect", id: 7 } }).link).toEqual({ kind: "connect", id: 7 });
  expect(updateGroupSchema.parse({ link: null }).link).toBeNull();
  // Left out means "don't touch it", which isn't the same as unlinking.
  expect("link" in updateGroupSchema.parse({ name: "Sound Crew" })).toBe(false);
});

test("a name sent along with the link is ignored: the server looks it up", () => {
  expect(createGroupSchema.parse({ name: "Sound", memberIds: [], link: { kind: "connect", id: 7, name: "Made up" } }).link).toEqual({ kind: "connect", id: 7 });
});

test("bad links are refused", () => {
  for (const link of [{ kind: "ministry", id: "worship" }, { kind: "connect", id: 0 }, { kind: "connect", id: "7" }, { kind: "team", id: 1 }]) {
    expect(updateGroupSchema.safeParse({ link }).success, JSON.stringify(link)).toBe(false);
    expect(adminGroupSchema.safeParse({ name: "x", link }).success, JSON.stringify(link)).toBe(false);
  }
});

test("apps before 0.23.1 can still send a department", () => {
  expect(updateGroupSchema.parse({ name: "Sound", department: "Production" })).toEqual({ name: "Sound", department: "Production" });
});

test("ministry names are trimmed and can't be blank", () => {
  expect(ministrySchema.parse({ name: "  Worship " }).name).toBe("Worship");
  expect(ministrySchema.safeParse({ name: "   " }).success).toBe(false);
});

test("a chat says what it's for", () => {
  expect(chatPurpose({ link: { kind: "ministry", name: "Worship" }, department: "Worship" })).toBe("Worship");
  expect(chatPurpose({ link: { kind: "connect", name: "Tuesday Group" }, department: null })).toBe("Connect Group");
  expect(chatPurpose({ department: "Media" })).toBe("Media");
  expect(chatPurpose({ link: null, department: null })).toBeNull();
  expect(chatPurpose(undefined)).toBeNull();
});

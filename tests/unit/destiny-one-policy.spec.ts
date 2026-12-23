import { test, expect } from "@playwright/test";
import {
  toPrefixQuery,
  appGate,
  optionalUpdate,
  contentPreview,
  PUSH_PREVIEW_CHARS,
  pushPreviewText,
  REQUIRED_CONSENTS,
  adultOnFromDateOfBirth,
  canCreateCommunity,
  canEditMessage,
  EDIT_WINDOW_MINUTES,
  topRole,
  D1_ROLE_LABELS,
  canCreateGroup,
  managesEverything,
  canPost,
  canSchedule,
  meetingDayLabel,
  validateScheduleTime,
  validatePollDeadline,
  MAX_SCHEDULE_DAYS,
  checkComposition,
  isAdult,
  nameChangeAllowance,
  outstandingConsents,
  validateMessageBody,
  type PolicyMember,
} from "../../packages/shared/src/destinyOne/policy";

/**
 * The TypeScript copy of Destiny One's safeguarding rules. The database is the
 * authority (tests/sql/destiny-one.sql proves that side); these tests pin the
 * copy the API and app use for early, friendly refusals, so it can't drift
 * into allowing something the database will then refuse — or worse, into
 * hiding a rule the app should be explaining.
 */

const member = (over: Partial<PolicyMember> = {}): PolicyMember => ({
  status: "active",
  roles: [],
  isAdult: true,
  ...over,
});

test.describe("adultOnFromDateOfBirth", () => {
  test("is the 18th birthday", () => {
    expect(adultOnFromDateOfBirth("2008-09-26")).toBe("2026-09-26");
  });

  test("29 February comes of age on 1 March in a non-leap year", () => {
    expect(adultOnFromDateOfBirth("2008-02-29")).toBe("2026-03-01");
  });

  test("29 February always rolls to 1 March (18 years on is never a leap year)", () => {
    expect(adultOnFromDateOfBirth("2012-02-29")).toBe("2030-03-01");
    expect(adultOnFromDateOfBirth("2012-02-28")).toBe("2030-02-28");
  });

  test("anything that isn't a real date is null (treated as a minor)", () => {
    for (const bad of [null, undefined, "", "not a date", "2008-02-30", "2008-13-01", "26/09/2008"]) {
      expect(adultOnFromDateOfBirth(bad)).toBeNull();
    }
  });

  test("accepts a timestamp and uses only the date", () => {
    expect(adultOnFromDateOfBirth("2000-01-15T00:00:00Z")).toBe("2018-01-15");
  });
});

test.describe("isAdult", () => {
  test("on the 18th birthday itself, they are an adult", () => {
    expect(isAdult("2026-09-26", "2026-09-26")).toBe(true);
  });
  test("the day before, they are not", () => {
    expect(isAdult("2026-09-26", "2026-09-25")).toBe(false);
  });
  test("no date means minor", () => {
    expect(isAdult(null, "2026-09-26")).toBe(false);
  });
});

test.describe("who can do what", () => {
  test("any of the three leader roles can create a community, if active and adult", () => {
    for (const role of ["admin", "cg_leader", "senior_leader"] as const) {
      expect(canCreateCommunity(member({ roles: [role] }))).toBe(true);
    }
    expect(canCreateCommunity(member())).toBe(false);
    expect(canCreateCommunity(member({ roles: ["senior_leader"], status: "suspended" }))).toBe(false);
    expect(canCreateCommunity(member({ roles: ["senior_leader"], isAdult: false }))).toBe(false);
  });

  test("any of the three leader roles can create groups; members can't", () => {
    for (const role of ["admin", "cg_leader", "senior_leader"] as const) {
      expect(canCreateGroup(member({ roles: [role] }))).toBe(true);
    }
    expect(canCreateGroup(member())).toBe(false);
    expect(canCreateGroup(member({ roles: ["cg_leader"], status: "pending" }))).toBe(false);
  });

  test("the tag is the highest role held: Admin, then Senior Leader, then CG Leader", () => {
    expect(topRole([])).toBe(null);
    expect(topRole(["cg_leader"])).toBe("cg_leader");
    // Only Admins and Senior Leaders manage groups they don't run.
    expect(managesEverything(["cg_leader"])).toBe(false);
    expect(managesEverything(["cg_leader", "senior_leader"])).toBe(true);
    expect(managesEverything(["admin"])).toBe(true);
    expect(topRole(["cg_leader", "senior_leader"])).toBe("senior_leader");
    expect(topRole(["cg_leader", "admin", "senior_leader"])).toBe("admin");
    expect(D1_ROLE_LABELS.cg_leader).toBe("CG Leader");
  });

  test("nobody posts in a frozen group", () => {
    expect(canPost({ member: member(), groupKind: "group", groupState: "frozen", myRole: "admin" })).toBe(false);
  });

  test("only admins post in Announcements", () => {
    expect(canPost({ member: member(), groupKind: "announcements", groupState: "active", myRole: "member" })).toBe(false);
    expect(canPost({ member: member(), groupKind: "announcements", groupState: "active", myRole: "admin" })).toBe(true);
  });

  test("minors can post in an ordinary active group", () => {
    expect(
      canPost({ member: member({ isAdult: false }), groupKind: "group", groupState: "active", myRole: "member" }),
    ).toBe(true);
  });

  test("non-members can't post", () => {
    expect(canPost({ member: member(), groupKind: "group", groupState: "active", myRole: null })).toBe(false);
  });
});

test.describe("group composition", () => {
  test("two people is a 1:1 in disguise and is refused", () => {
    expect(checkComposition({ members: 2, adults: 2 })).toMatchObject({ ok: false });
  });
  test("fewer than two adults is refused", () => {
    expect(checkComposition({ members: 10, adults: 1 })).toMatchObject({ ok: false });
  });
  test("three people with two adults is the minimum that passes", () => {
    expect(checkComposition({ members: 3, adults: 2 })).toEqual({ ok: true });
  });
});

test.describe("messages", () => {
  test("empty is refused unless there's an attachment", () => {
    expect(validateMessageBody("   ", false)).toMatchObject({ ok: false });
    expect(validateMessageBody("", true)).toEqual({ ok: true });
  });
  test("over 4000 characters is refused", () => {
    expect(validateMessageBody("x".repeat(4001), false)).toMatchObject({ ok: false });
    expect(validateMessageBody("x".repeat(4000), false)).toEqual({ ok: true });
  });
});

test.describe("consents", () => {
  test("everything is outstanding until accepted", () => {
    expect(outstandingConsents([])).toEqual([...REQUIRED_CONSENTS]);
  });
  test("an old version doesn't count", () => {
    const accepted = REQUIRED_CONSENTS.map((c) => ({ ...c, version: "2000-01" }));
    expect(outstandingConsents(accepted)).toHaveLength(REQUIRED_CONSENTS.length);
  });
  test("the chat review notice is always required", () => {
    // Members must be told chats aren't end-to-end encrypted and can be
    // reviewed by safeguarding. Removing this would be a GDPR transparency gap.
    expect(REQUIRED_CONSENTS.map((c) => c.document)).toContain("chat_review_notice");
  });
});

test.describe("pushPreviewText", () => {
  test("sender and first line only", () => {
    expect(pushPreviewText({ senderName: "Leah Simmons", body: "Thanks Jonathan\nSee you Sunday", attachmentMime: null })).toBe("Leah Simmons: Thanks Jonathan");
  });
  test("long lines are cut with an ellipsis", () => {
    const out = pushPreviewText({ senderName: "Tom", body: "a".repeat(300), attachmentMime: null });
    expect(out.length).toBe("Tom: ".length + PUSH_PREVIEW_CHARS);
    expect(out.endsWith("\u2026")).toBe(true);
  });
  test("attachment-only messages", () => {
    expect(pushPreviewText({ senderName: "Sam", body: null, attachmentMime: "image/jpeg" })).toBe("Sam: Photo");
    expect(pushPreviewText({ senderName: "Sam", body: "  ", attachmentMime: "application/pdf" })).toBe("Sam: File");
  });
});

test.describe("contentPreview", () => {
  const poll = { kind: "poll" as const, poll: { id: "p1", question: "Pizza or curry?", options: [{ id: "o1", label: "Pizza" }, { id: "o2", label: "Curry" }], allowMultiple: false, totalVoters: 0, votes: [], myOptionIds: [] } };
  const event = { kind: "event" as const, event: { seriesKey: "s", slug: "youth-night", name: "Youth Night", startsAt: "2026-10-09T18:30:00Z", location: null, imageUrl: null, webUrl: "https://example.com" } };

  test("a poll reads as its question, an event as its name", () => {
    expect(contentPreview(poll)).toBe("Poll: Pizza or curry?");
    expect(contentPreview(event)).toBe("Event: Youth Night");
  });
  test("nothing to show for an ordinary message", () => {
    expect(contentPreview(null)).toBeNull();
    expect(contentPreview(undefined)).toBeNull();
  });
  test("a poll's notification says what it's about rather than 'New message'", () => {
    expect(pushPreviewText({ senderName: "Sam", body: contentPreview(poll), attachmentMime: null })).toBe("Sam: Poll: Pizza or curry?");
  });
});

test.describe("toPrefixQuery", () => {
  test("words become prefix terms", () => {
    expect(toPrefixQuery("Run  sheet!")).toBe("run:* & sheet:*");
  });
  test("operators and quotes can't get through", () => {
    expect(toPrefixQuery("a' | !b & (c)")).toBe("a:* & b:* & c:*");
  });
  test("too short or empty finds nothing", () => {
    expect(toPrefixQuery("")).toBeNull();
    expect(toPrefixQuery("x")).toBeNull();
    expect(toPrefixQuery("!!!")).toBeNull();
  });
  test("accented letters are kept", () => {
    expect(toPrefixQuery("Café")).toBe("café:*");
  });
});

test.describe("appGate (forced update / maintenance)", () => {
  const config = {
    minBuild: { ios: 5, android: 3 },
    forceUpdateMessage: null,
    maintenanceMessage: null,
    storeUrl: { ios: "itms-beta://", android: "https://play.google.com/store/apps/details?id=uk.destinytees.one" },
  };

  test("no config yet (first launch offline) never blocks", () => {
    expect(appGate(undefined, "ios", 1)).toBe("ok");
  });
  test("builds below the platform minimum must update", () => {
    expect(appGate(config, "ios", 4)).toBe("update");
    expect(appGate(config, "android", 2)).toBe("update");
  });
  test("builds at or above the minimum run", () => {
    expect(appGate(config, "ios", 5)).toBe("ok");
    expect(appGate(config, "android", 9)).toBe("ok");
  });
  test("each platform uses its own minimum", () => {
    expect(appGate(config, "android", 4)).toBe("ok");
  });
  test("no native build number (Expo Go, web) always runs", () => {
    expect(appGate(config, "ios", null)).toBe("ok");
    expect(appGate(config, "web", null)).toBe("ok");
  });
  test("maintenance blocks every build, even with no build number", () => {
    const down = { ...config, maintenanceMessage: "Back at 3pm." };
    expect(appGate(down, "ios", 99)).toBe("maintenance");
    expect(appGate(down, "web", null)).toBe("maintenance");
  });
});

test.describe("optionalUpdate (update available prompt)", () => {
  const config = {
    minBuild: { ios: 1, android: 1 },
    forceUpdateMessage: null,
    maintenanceMessage: null,
    storeUrl: { ios: "itms-beta://", android: "https://play.google.com/store/apps/details?id=uk.destinytees.one" },
    latestVersion: "0.13",
    latestVersionNotes: [],
  };

  test("off when there's no config or no latest version", () => {
    expect(optionalUpdate(undefined, "0.12.0")).toBeNull();
    expect(optionalUpdate({ ...config, latestVersion: null }, "0.12.0")).toBeNull();
    expect(optionalUpdate({ ...config, latestVersion: undefined }, "0.12.0")).toBeNull();
  });
  test("an older X.X is offered the update", () => {
    expect(optionalUpdate(config, "0.12.0")).toBe("0.13");
    expect(optionalUpdate(config, "0.9.4")).toBe("0.13");
  });
  test("patch releases never prompt", () => {
    expect(optionalUpdate({ ...config, latestVersion: "0.13.1" }, "0.13.0")).toBeNull();
    expect(optionalUpdate(config, "0.13.2")).toBeNull();
  });
  test("same or newer apps aren't prompted", () => {
    expect(optionalUpdate(config, "0.13.0")).toBeNull();
    expect(optionalUpdate(config, "0.14.0")).toBeNull();
    expect(optionalUpdate(config, "1.0.0")).toBeNull();
  });
  test("compares numbers, not text", () => {
    expect(optionalUpdate({ ...config, latestVersion: "0.10" }, "0.9.0")).toBe("0.10");
    expect(optionalUpdate({ ...config, latestVersion: "1.0" }, "0.13.0")).toBe("1.0");
  });
});

test.describe("minimum age (13, decided 2026-09-28)", () => {
  test("the date someone turns 13", async () => {
    const { minimumAgeOn } = await import("../../packages/shared/src/destinyOne/policy");
    expect(minimumAgeOn("2012-03-04")).toBe("2025-03-04");
    expect(minimumAgeOn("2012-02-29")).toBe("2025-03-01"); // leap-day birthdays turn 13 on 1 March
    expect(minimumAgeOn("not a date")).toBeNull();
  });

  test("under 13 is refused, 13 today is allowed, no date of birth isn't judged", async () => {
    const { isUnderMinimumAge } = await import("../../packages/shared/src/destinyOne/policy");
    expect(isUnderMinimumAge("2014-01-01", "2026-09-28")).toBe(true);
    expect(isUnderMinimumAge("2013-09-28", "2026-09-28")).toBe(false);
    expect(isUnderMinimumAge(null, "2026-09-28")).toBe(false);
  });
});

test.describe("name changes", () => {
  const now = new Date("2026-09-29T12:00:00Z");
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();
  test("two are allowed in 30 days", () => {
    expect(nameChangeAllowance([], now)).toEqual({ left: 2, nextAt: null });
    expect(nameChangeAllowance([daysAgo(3)], now)).toEqual({ left: 1, nextAt: null });
  });
  test("the third is refused until the oldest ages out", () => {
    const r = nameChangeAllowance([daysAgo(3), daysAgo(10)], now);
    expect(r.left).toBe(0);
    expect(r.nextAt).toBe(new Date(now.getTime() + 20 * 86400000).toISOString());
  });
  test("changes older than 30 days don't count", () => {
    expect(nameChangeAllowance([daysAgo(31), daysAgo(45)], now).left).toBe(2);
  });
});

test.describe("canEditMessage", () => {
  const now = Date.parse("2026-10-06T12:00:00Z");
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();
  const base = { mine: true, deleted: false, body: "Hello", id: 5, createdAt: ago(1) };
  test("my own sent text, inside the window", () => {
    expect(canEditMessage(base, now)).toBe(true);
  });
  test("closes after the window", () => {
    expect(canEditMessage({ ...base, createdAt: ago(EDIT_WINDOW_MINUTES) }, now)).toBe(false);
  });
  test("never someone else's, a deleted one, one without text, or one still sending", () => {
    expect(canEditMessage({ ...base, mine: false }, now)).toBe(false);
    expect(canEditMessage({ ...base, deleted: true }, now)).toBe(false);
    expect(canEditMessage({ ...base, body: null }, now)).toBe(false);
    expect(canEditMessage({ ...base, id: -3 }, now)).toBe(false);
  });
});

test.describe("videos", () => {
  test("are a recognised upload type, and push as Video", async () => {
    const { UPLOAD_MIME_TYPES, isVideoMime, pushPreviewText } = await import("../../packages/shared/src/destinyOne/policy");
    expect(UPLOAD_MIME_TYPES).toContain("video/mp4");
    expect(isVideoMime("video/quicktime")).toBe(true);
    expect(isVideoMime("image/png")).toBe(false);
    expect(pushPreviewText({ senderName: "Leah", body: null, attachmentMime: "video/mp4" })).toBe("Leah: Video");
  });

  test("the upload rules: 150 MB and 3 minutes for video, 20 MB for the rest", async () => {
    const { uploadSchema } = await import("../../lib/destinyOne/schemas");
    const MB = 1024 * 1024;
    expect(uploadSchema.safeParse({ mimeType: "video/mp4", sizeBytes: 100 * MB, durationMs: 90_000 }).success).toBe(true);
    expect(uploadSchema.safeParse({ mimeType: "video/mp4", sizeBytes: 151 * MB, durationMs: 90_000 }).success).toBe(false);
    expect(uploadSchema.safeParse({ mimeType: "video/mp4", sizeBytes: 10 * MB, durationMs: 181_000 }).success).toBe(false);
    expect(uploadSchema.safeParse({ mimeType: "video/mp4", sizeBytes: 10 * MB }).success).toBe(false);
    expect(uploadSchema.safeParse({ mimeType: "image/jpeg", sizeBytes: 21 * MB }).success).toBe(false);
    expect(uploadSchema.safeParse({ mimeType: "image/jpeg", sizeBytes: 5 * MB }).success).toBe(true);
  });
});

test.describe("scheduling", () => {
  const leader: PolicyMember = { status: "active", roles: ["senior_leader"], isAdult: true };
  const member: PolicyMember = { status: "active", roles: [], isAdult: true };
  const open = { groupKind: "group" as const, groupState: "active" as const };

  test("leaders and group admins can schedule, plain members can't", () => {
    expect(canSchedule({ member: leader, ...open, myRole: "member" })).toBe(true);
    expect(canSchedule({ member, ...open, myRole: "admin" })).toBe(true);
    expect(canSchedule({ member, ...open, myRole: "member" })).toBe(false);
  });

  test("nobody can schedule where they couldn't post", () => {
    expect(canSchedule({ member: leader, groupKind: "group", groupState: "frozen", myRole: "admin" })).toBe(false);
    expect(canSchedule({ member: leader, groupKind: "announcements", groupState: "active", myRole: "member" })).toBe(false);
    expect(canSchedule({ member: leader, groupKind: "announcements", groupState: "active", myRole: "admin" })).toBe(true);
    expect(canSchedule({ member: leader, ...open, myRole: null })).toBe(false);
    expect(canSchedule({ member: { ...leader, status: "suspended" }, ...open, myRole: "admin" })).toBe(false);
  });

  const now = new Date("2026-11-10T09:00:00Z");
  const at = (ms: number) => new Date(now.getTime() + ms);

  test("a message can be scheduled from a minute to 30 days ahead", () => {
    expect(validateScheduleTime(at(30_000), now).ok).toBe(false);
    expect(validateScheduleTime(at(-1000), now).ok).toBe(false);
    expect(validateScheduleTime(at(60_000), now).ok).toBe(true);
    expect(validateScheduleTime(at(MAX_SCHEDULE_DAYS * 86_400_000), now).ok).toBe(true);
    expect(validateScheduleTime(at(MAX_SCHEDULE_DAYS * 86_400_000 + 1000), now).ok).toBe(false);
    expect(validateScheduleTime(new Date("nope"), now).ok).toBe(false);
  });

  test("a poll deadline has to come after the poll goes out", () => {
    const sendsAt = at(3 * 86_400_000);
    expect(validatePollDeadline(at(86_400_000), sendsAt, now).ok).toBe(false);
    expect(validatePollDeadline(new Date(sendsAt.getTime() + 30_000), sendsAt, now).ok).toBe(false);
    expect(validatePollDeadline(new Date(sendsAt.getTime() + 3_600_000), sendsAt, now).ok).toBe(true);
    expect(validatePollDeadline(at(61 * 86_400_000), now, now).ok).toBe(false);
    expect(validatePollDeadline(new Date("nope"), now, now).ok).toBe(false);
  });
});

test("a prayer request is summarised in one line like a poll", () => {
  expect(contentPreview({ kind: "prayer", prayer: { text: "My interview on Friday", prayedCount: 3, iPrayed: false, answeredAt: null, answerUpdate: null } })).toBe(
    "Prayer request: My interview on Friday",
  );
});

test("a group's meeting day reads as a plural weekday, or nothing when it varies", () => {
  expect(meetingDayLabel(1)).toBe("Mondays");
  expect(meetingDayLabel(7)).toBe("Sundays");
  expect(meetingDayLabel(null)).toBeNull();
  expect(meetingDayLabel(0)).toBeNull();
  expect(meetingDayLabel(8)).toBeNull();
});

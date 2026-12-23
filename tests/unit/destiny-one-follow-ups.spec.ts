import { expect, test } from "@playwright/test";
import { isCareReply, parseFollowUps } from "../../lib/destinyOne/followUps";

// The questions DestinyAI's chat suggests asking next.

const json = (questions: unknown) => JSON.stringify({ questions });

test("nothing is suggested after a reply that points to help", () => {
  expect(isCareReply("Please tell a leader. You can call Childline on 0800 1111.")).toBe(true);
  expect(isCareReply("If you're in danger right now, call 999.")).toBe(true);
  expect(isCareReply("Samaritans are free on 116 123.")).toBe(true);
  expect(isCareReply("Youth is on Wednesday at 7pm.")).toBe(false);
  expect(isCareReply("The bag is £19.99.")).toBe(false);
});

test("keeps up to three short questions", () => {
  expect(parseFollowUps(json([" Is there  parking? ", "What time does it start?", "Is there kids' church?", "A fourth?"]))).toEqual(["Is there parking?", "What time does it start?", "Is there kids' church?"]);
});

test("drops repeats, links, long ones and anything already asked", () => {
  expect(parseFollowUps(json(["Is there parking?", "is there parking", "See https://x.com", "x".repeat(61), 7, "When is Alpha?"]), ["When is Alpha"])).toEqual(["Is there parking?"]);
});

test("anything that isn't the JSON asked for gives none", () => {
  expect(parseFollowUps("Sure! Here are some questions")).toEqual([]);
  expect(parseFollowUps("{}")).toEqual([]);
  expect(parseFollowUps(json("Is there parking?"))).toEqual([]);
});

import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { overMinute } from "../../lib/rateLimit";
import { QUESTIONS_PER_MINUTE, cooldownAnswer } from "../../lib/smartSearch";

/** 5 questions a minute each, for Smart Search and DestinyAI (lib/rateLimit.ts, tooManyQuestions). */

const T = 1_000_000;
const ask = (key: string, at: number) => overMinute(key, QUESTIONS_PER_MINUTE, at);

test("five questions in a minute are allowed and the sixth is refused", () => {
  expect(QUESTIONS_PER_MINUTE).toBe(5);
  for (let i = 0; i < 5; i++) expect(ask("six", T + i)).toBe(false);
  expect(ask("six", T + 5)).toBe(true);
});

test("it is any 60 seconds, not the minute on the clock", () => {
  for (let i = 0; i < 5; i++) ask("sliding", T + i * 10_000);
  expect(ask("sliding", T + 59_999)).toBe(true);
  // Only the first question is a minute old, so only one more fits.
  expect(ask("sliding", T + 60_000)).toBe(false);
  expect(ask("sliding", T + 60_001)).toBe(true);
});

test("being refused never locks anyone out for longer", () => {
  for (let i = 0; i < 5; i++) ask("no-cooldown", T);
  for (let i = 1; i < 50; i++) expect(ask("no-cooldown", T + i * 1000)).toBe(true);
  expect(ask("no-cooldown", T + 60_000)).toBe(false);
});

test("one person's questions don't use up another's", () => {
  for (let i = 0; i < 6; i++) ask("person-a", T);
  expect(ask("person-b", T)).toBe(false);
});

test("Smart Search and DestinyAI both check the limit before calling the AI", () => {
  const chat = readFileSync("app/api/chat/route.ts", "utf8");
  const post = chat.slice(chat.indexOf("export async function POST"));
  expect(post.indexOf("askerLimit(request)")).toBeGreaterThan(-1);
  expect(post.indexOf("askerLimit(request)")).toBeLessThan(post.indexOf("getOpenAI()"));

  const assistant = readFileSync("lib/destinyOne/assistant.server.ts", "utf8");
  const answer = assistant.slice(assistant.indexOf("export async function answer"));
  expect(answer.indexOf('tooManyQuestions("assistant", caller.member.id)')).toBeGreaterThan(-1);
  expect(answer.indexOf("tooManyQuestions(")).toBeLessThan(answer.indexOf("getOpenAI()"));
});

test("DestinyAI's daily limit is counted per member, just before the AI is called", () => {
  const assistant = readFileSync("lib/destinyOne/assistant.server.ts", "utf8");
  expect(assistant).toContain("const DAILY_QUESTIONS = 100;");
  const answer = assistant.slice(assistant.indexOf("export async function answer"));
  const daily = answer.indexOf('limitKey("assistant-day", caller.member.id), DAILY_QUESTIONS, 24 * 60 * 60)');
  // After the minute limit and the text-only reply: neither should use the day up.
  expect(daily).toBeGreaterThan(answer.indexOf("tooManyQuestions("));
  expect(daily).toBeGreaterThan(answer.indexOf("TEXT_ONLY"));
  expect(daily).toBeLessThan(answer.indexOf("await generate("));
});

test("the message says what the limit is", () => {
  expect(cooldownAnswer().answer).toContain("5 questions a minute");
});

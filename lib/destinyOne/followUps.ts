// The questions DestinyAI's chat suggests asking next: the rules, kept apart
// from the model call (followUps.server.ts) so they can be tested.

export const MAX_FOLLOW_UPS = 3;
const MAX_LENGTH = 60;

/** A reply that pointed someone to help. Nothing is suggested after one: "What's on this week?" would be crass there. */
export function isCareReply(text: string): boolean {
  return /childline|samaritans|safeguarding|\b999\b|0800 ?1111|116 ?123/i.test(text);
}

/** The model's answer as questions fit to show, or none if it isn't what was asked for. */
export function parseFollowUps(raw: string, asked: string[] = []): string[] {
  let list: unknown;
  try {
    list = (JSON.parse(raw) as { questions?: unknown }).questions;
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const seen = new Set(asked.map(key));
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const question = item.replace(/\s+/g, " ").trim();
    if (!question || question.length > MAX_LENGTH || /https?:|www\.|@/i.test(question) || seen.has(key(question))) continue;
    seen.add(key(question));
    out.push(question);
    if (out.length === MAX_FOLLOW_UPS) break;
  }
  return out;
}

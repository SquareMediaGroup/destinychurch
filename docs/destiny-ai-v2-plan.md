# Destiny AI V2: replies with cards (plan)

**Status:** Draft for Kai's review. **Date:** 18 December 2026. **Target:** V2, July to August 2027 (see the roadmap: V1 Jan 2027 ships with DestinyAI switched off, V3 is voice calls, about Jan 2028).
**Scope of this doc:** plan only. No app code changes.

## The idea in one paragraph

When a member asks DestinyAI something, it answers with a short piece of text **plus cards** taken from a fixed Destiny One catalogue (event card with RSVP, sermon card, prayer request form, give link). The AI only chooses *which* card and fills in *data*. It never writes screens, layouts or buttons. Everything on the screen was built by us, in advance, and reviewed.

## Where this comes from

Research (18 Dec 2026, from public reporting, not independently verified by us):

- ChatGPT's "intelligent UI" launched on 7 October 2026 with GPT-6. It answers with native, streamable components from a library, instead of only text.
- It is separate from the Apps SDK (MCP Apps), where third-party widgets run inside an iframe. We are copying the first idea (a fixed native library), not the second (running someone else's code in our app).
- Risks people raised: deceptive patterns (a model nudging someone to tap), inconsistency (the same question looks different each time), and data leaks through buttons and forms (a prefilled form or link that sends private details out).

## Good news: most of the foundation already exists

DestinyAI is already built and live behind an admin switch (`d1_settings.assistant_enabled`, off for V1). The card idea is already how it works today:

| Piece | Where it is today |
|---|---|
| Fixed card shapes | `D1MessageContent` in `packages/shared/src/destinyOne/types.ts`: `event`, `sermon`, `card`, `prayer`, `poll` |
| Church cards (person, visit, giving, live, course, job, weather, directions, shop) | `packages/shared/src/churchCards.ts`, built in `lib/churchCards.ts` |
| Model only picks, server builds | The comment in `churchCards.ts`: "The model never writes a card". Bank details and times cannot be invented. |
| Tools that attach cards | `share_event`, `share_sermon` in `lib/destinyOne/assistant.server.ts` |
| Limits | 4 tool rounds, 6 questions per member per minute, answers capped at 3500 characters |

So V2 is **not** "build a generative UI". It is "extend a card catalogue we already have, make the cards interactive, and write down the rules".

## Fit with the V1 Church tab and RSVPs

V1 (merged) gives us the screens the cards should reuse:

- **Church tab** (`(tabs)/church.tsx`): sermons, live, give, events, Serving checklists.
- **Event RSVPs** (`/one/events/rsvp`, `d1_event_rsvps`): going / maybe, counts for everyone, names for adult leaders only.
- **Event screen** (`event/[slug].tsx`) and prayer messages already exist.

Rule for V2: **a card is a small version of a V1 screen, calling the same API.** An RSVP tapped in a chat card goes to the same `PUT /one/events/rsvp` as the event screen, so permissions, rate limits and the leaders-only names rule come for free. We must not build a second, AI-only path to the same data.

One gap to note: today's event card in chat is a snapshot that opens the website. It has no RSVP button. V2 adds it.

## The V2 card catalogue (first set)

| Card | Filled in by the AI | Buttons | Goes through |
|---|---|---|---|
| Event card | which event (`seriesKey`, `slug`) | **Going**, **Maybe**, **Open event** | Existing RSVP API; event details are read live on the server, not written by the model |
| Sermon card | which sermon (`videoId`) | **Play** (embedded player), **Open in Church tab** | Existing sermon archive |
| Prayer request form | optional starting text only | **Send to prayer wall** (member edits first) | Existing prayer message path, so reporting, retention and safeguarding review all still apply |
| Give link | nothing (fixed card) | **Give** | Opens the destinytees.uk give page in Safari (Apple 3.2.2). Never an in-app payment form. |
| Info and person cards | as today | as today | Unchanged |

Later candidates, only after the first four prove themselves: serving checklist shortcut ("you're serving today"), group meet-up RSVP, Bible passage card.

## Rules (these are the hard part, so they come first)

1. **The AI fills in data only.** No generated screens, layouts, labels or button text. Card text that is not data (button names, headings) is fixed in the app.
2. **Server builds, model picks.** The model returns a card type and ids. The server looks up the real data and builds the card, as it does today. A model that names an event that does not exist gets no card.
3. **Every action goes through normal permissions.** A button calls the same API with the member's own session. If they could not do it from the normal screen (blocked, under 13, suspended, group paused, not a leader), the card cannot do it either.
4. **Nothing is sent without a tap.** A card can pre-fill, never submit. The prayer form shows the text and the member taps Send. RSVP changes on a tap, never on the AI's say-so. No tap, no write.
5. **Links go only to `destinytees.uk` or open Safari for giving.** Allow-list checked on the server when the card is built and again in the app when the link is opened. Anything else is dropped. No `mailto:` or `tel:` generated by the model.
6. **No private data goes into a card or a link.** Names, email, other members' RSVPs and chat content are never put in a URL or a prefilled field. The AI still only sees what the asker can see (existing rule for groups).
7. **No nudging.** No urgency wording, no countdown pressure, no guilt text, no default-selected "going". Giving is never suggested unless the member asked about giving.
8. **Looks the same every time.** Same component, same layout, same button order. The AI cannot restyle a card.
9. **Safeguarding still applies.** Cards and AI answers are messages like any other: reportable, in the safeguarding transcript, kept for the normal retention. Under-18s get the same cards but no extra ones (for example no prayer-wall posting without the existing rules).
10. **Off switch stays.** `assistant_enabled` can turn the whole thing off without an app release. Add a per-card kill switch so one card can be pulled alone.

## Rough build order

1. **Sign-off first** (Jun 2027, can start now): DPIA update for AI answers and cards, under-18s decision, privacy notice wording. These are the slow part, as for the original DestinyAI plan.
2. **Card contract:** one shared type for "AI card" with a version number, a server-side allow-list for links, and tests that prove rules 2 to 6 (a bad link is dropped, an unknown event gives no card).
3. **Interactive event card:** RSVP buttons calling the existing API. This also proves the "same API, same permissions" rule.
4. **Sermon and give cards:** polish what exists, add the Safari-only give behaviour and its link check.
5. **Prayer request form card:** pre-fill, edit, tap to send.
6. **Safety pass:** try to trick it (prompt injection through event descriptions or sermon titles, leaky links, odd inputs), then fix.
7. **Internal beta** with leaders, then a staged switch-on by the admin setting. Expect an X.X release for the app, since it changes how DestinyAI looks.

## Open questions for Kai

1. **Under-18s:** do 13 to 17 year olds get DestinyAI at all in V2, and with which cards? (The roadmap lists this as sign-off work.)
2. **Prayer card:** should the AI be allowed to suggest a prayer request at all, or only open the empty form when a member asks? Suggesting one is more sensitive than it looks.
3. **Give card:** only when the member asks about giving, or also when they ask about missions and projects? Recommendation: only when asked.
4. **Group chats:** can cards appear when someone tags `@DestinyAI` in a group, where several people see the answer? An RSVP card there is fine, a prayer form probably is not. Recommendation: info cards only in groups.
5. **Which model provider?** AI Gateway is the current setup, with an OpenAI fallback. Does V2 stay on that, or does the data-protection review prefer one provider?
6. **Who reviews wording?** Someone should own the fixed card text and the "no nudging" rule.
7. **Do we want a "why am I seeing this?" line** on cards, so members know the AI chose it?
8. **Android:** is the card set built for iPhone first, or both from day one?

## What I'd change if you want a better idea

Keep V2 to the four cards above and resist adding a fifth until the first four have been used for a month. The safety value of a fixed catalogue disappears the moment the catalogue grows faster than we can review it.

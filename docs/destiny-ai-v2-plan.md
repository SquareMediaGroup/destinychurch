# Destiny AI V2: replies with cards or composed layouts (plan)

**Status:** Draft v2 for Kai's review (revised 18 Dec 2026 after Kai's correction). **Target:** V2, July to August 2027 (V1 Jan 2027 ships with DestinyAI switched off; V3 is voice calls, about Jan 2028).
**Scope:** plan only. No app code changes.

## What D1 does today, and what ChatGPT does (they are not close)

Correction to the first draft of this doc, which wrongly said D1 "already works this way".

- **Destiny One today: fixed blocks.** We hand the model a small set of ready-made blocks it can pick from: `event`, `sermon`, `card` (person, visit, giving, live, course, job, weather, directions, shop), `prayer`, `poll` (`D1MessageContent` in `packages/shared/src/destinyOne/types.ts`, `churchCards.ts`, `share_event` and `share_sermon` in `lib/destinyOne/assistant.server.ts`). The model chooses *which* block and *which* item. The server builds the block, and the app draws it the one way we designed. The model has no say over layout.
- **ChatGPT intelligent UI (launched 7 Oct 2026 with GPT-6): the model designs the UI.** Per the research brief (not independently verified by us), the model composes its own interface inside the chat, within the guidelines and constraints the host allows, using a library of native streamable components. It decides what goes on screen and how it is arranged for *this* answer. It is separate from the Apps SDK (MCP Apps), where third-party widgets run in an iframe.
- **The real gap:** D1 has a catalogue of whole blocks. ChatGPT has a library of *parts* that the model assembles into layouts nobody pre-designed. D1 cannot do that today.

## The two options

**Option A: fixed-card catalogue (lower risk).** Extend what we have. Each card is a finished design. The AI fills in data only. Four first cards: event with RSVP, sermon, prayer request form, give link.

**Option B: composed layouts (higher reward, higher risk).** Replace "pick a card" with "write a layout". The model outputs a small layout spec (JSON) built only from approved primitives. The app renders it. Nobody has designed that exact screen before.

### What Option B would need

**Primitives (the only vocabulary the model has):**
- Structure: `stack`, `row`, `section`, `divider` (depth and count limits).
- Content: `heading`, `text`, `badge`, `image` (only from our own image sources), `list`, `table`, `chart` (bar and line from numbers the server supplies).
- Actions: `button` and `link`. A button carries an **action id from an allow-list** (`rsvp.going`, `open.event`, `open.sermon`, `give.open`), never a URL or code written by the model.
- Input: `form` with fields from a fixed set (short text, long text, choice, toggle). Submit is an allow-listed action, not a free address.
- Existing blocks (event, sermon, person, prayer) stay available as primitives, so B includes A.

**Style limits:** the model picks from tokens only (spacing small/medium/large, emphasis normal/strong, one accent role). No colours, fonts, sizes, positions, animation or custom icons. Light and dark mode, Dynamic Type, and the Appearance themes come from the app, not the model.

**Pieces to build:**
1. A versioned layout schema and a strict validator (server and app both validate; unknown or oversized specs are dropped, not repaired).
2. A renderer in the app, plus streaming so a layout fills in as it is generated.
3. A data channel: the model references data ("event 123"), the server resolves it. The model never types in times, prices, bank details or names.
4. An action router so every button runs through the same APIs and permission checks as the normal screens.
5. Accessibility for generated screens (labels, reading order, focus), which is harder when nobody has looked at the layout.
6. Storage of the spec with the message, so safeguarding can see exactly what a member saw.
7. A test and eval harness: a set of prompts run on every model or prompt change, with automatic checks plus human review of a sample.

## Guardrails (apply to both options; B needs all of them)

1. **Data only from the server.** Facts (dates, places, amounts, bank details, names) are resolved server-side. A model cannot invent them.
2. **Every action goes through normal permissions.** A button calls the same API as the standard screen with the member's own session. If they could not do it normally (blocked, under 13, suspended, group paused, not a leader), the button cannot do it either. Same API, same rate limits, same leaders-only names rule for RSVPs.
3. **Nothing is sent without a tap.** Forms pre-fill at most. The member reads it and taps Send. No write happens on the AI's say-so.
4. **Links only to `destinytees.uk`, or Safari for giving (Apple 3.2.2).** Allow-list checked when the spec is built and again when tapped. No `mailto:`, `tel:` or other schemes written by the model. Giving never takes a payment inside the app.
5. **No private data in links or prefilled fields.** Names, emails, other members' RSVPs and chat content never go into a URL, a form default or a hidden field.
6. **No nudging.** No urgency, countdowns, guilt text or pre-selected "going". Giving is only shown when the member asked about giving.
7. **Reserved looks.** Safeguarding UI (report, block, leave, "this is an AI"), system notices and the Give button style are reserved. The model cannot make anything that looks like them.
8. **Everything is a message.** Specs are reportable, kept for the normal retention, and visible in the safeguarding transcript.
9. **Kill switches.** The existing `assistant_enabled` switch, plus a per-primitive and per-action switch.

## Risks, and how B makes each one bigger

| Risk | Option A | Option B |
|---|---|---|
| **Deceptive patterns** (a fake urgent banner, a lookalike Give or report button, a button that says one thing and does another) | Low: we designed every card and its button labels | **High:** the model writes labels and arrangement. Needs label rules, reserved looks and an action-matches-label check |
| **Inconsistency** (same question looks different each time, members get confused) | None | **Real:** fixed by tokens and a few approved layout patterns, but never fully removed |
| **Data leaks through buttons and forms** | Low: few forms, all designed | **Medium to high:** more forms and prefill. Needs guardrails 3 and 5 enforced in code and tested |
| **Prompt injection** (an event description or sermon title telling the model to build a harmful layout) | Low: model only picks ids | **Higher:** untrusted text sits next to a model that can shape the screen. Needs validator plus eval tests |
| **Safeguarding** (under-18s see AI-composed content nobody reviewed; group chats show one answer to many people) | Reviewable: finite set of cards | **Hard to review:** infinite layouts. Needs spec storage, minors and groups restricted to a safe subset |
| **Accessibility** | Tested once per card | Needs automatic checks, since layouts are new each time |
| **Cost and speed** | Cheap, fast (as today) | Longer prompts and outputs: slower and costlier per answer, with a hard cap per member |
| **Maintenance** | Add a card when needed | Schema is a permanent contract: every change must stay backwards compatible with old stored messages |

## Cost and effort (rough, before any design work)

- **Option A:** about 3 to 5 weeks for the four cards, including the card contract, link allow-list, RSVP buttons on the chat event card, prayer form card, and a safety pass. Mostly reuses the V1 Church tab and RSVP APIs.
- **Option B:** about 3 to 5 months for a safe first version (schema and validator, renderer with streaming, action router, spec storage and review, accessibility checks, eval harness), then ongoing cost for evals and model changes. Most of the effort is guardrails and testing, not drawing.
- **Sign-off (both):** DPIA update, privacy notice wording and the under-18s decision, as for the original DestinyAI. This is the slow part and can start now.
- These are my estimates, not measured. I'd confirm with a one-week spike before committing.

## Is B worth it, and when?

Honest view: **not for V2.**

- A church assistant mostly answers a handful of questions (service times, events, sermons, prayer, giving). Four to ten well-designed cards cover those better than a model-drawn screen would, and members can learn them.
- The value of B shows up when questions are open-ended ("compare these three courses and show me what fits my week"). We have little evidence members will ask for that.
- B's main risks (deceptive layouts, minors, safeguarding review) land on exactly the group this app is most careful about.
- ChatGPT has a large safety team and an eval operation behind its version. We would be building a small version of that alone.

**Recommendation:**
1. **V2 (Jul to Aug 2027): ship Option A.** Four cards, strict rules.
2. **After V2 launch: run a read-only spike for B** (about one week). Primitives are text, list, table, chart and the existing blocks, with no forms and no new actions. See whether members' real questions need it.
3. **V3 or later: decide on B from evidence.** Order if yes: read-only layouts, then allow-listed buttons, then forms last. Adults only and one-to-one chat only at first. No composed layouts in group chats or for under-18s until the safeguarding lead has seen it work.

## Fit with the V1 Church tab and RSVPs

V1 (merged) gives the screens that cards, and later layouts, should reuse: the Church tab (sermons, live, give, events, Serving checklists), event RSVPs (`/one/events/rsvp`, `d1_event_rsvps`, going or maybe, counts for everyone, names for adult leaders only), the event screen and prayer messages. Rule: a card or layout action calls the same API as the normal screen, never a separate AI-only path. One current gap: the event card in chat is a snapshot that opens the website and has no RSVP button. Option A adds it.

## Option A: first card catalogue

| Card | Filled in by the AI | Buttons | Goes through |
|---|---|---|---|
| Event | which event (`seriesKey`, `slug`) | Going, Maybe, Open event | Existing RSVP API; details read live on the server |
| Sermon | which sermon (`videoId`) | Play, Open in Church tab | Existing sermon archive |
| Prayer request form | optional starting text | Send to prayer wall (member edits first) | Existing prayer message path (reports, retention and safeguarding review still apply) |
| Give link | nothing | Give | Opens the destinytees.uk give page in Safari. Never an in-app payment |

Later candidates, one at a time: serving checklist shortcut, group meet-up RSVP, Bible passage card.

## Rough build order (Option A, V2)

1. Sign-off: DPIA update, notice wording, under-18s decision (start now).
2. Card contract: versioned card type, server-side link allow-list, tests for guardrails 1 to 5.
3. Interactive event card (RSVP through the existing API).
4. Sermon and give cards, with the Safari-only give link check.
5. Prayer request form card.
6. Safety pass: prompt injection through event and sermon text, leaky links, odd inputs.
7. Leaders' beta, then staged switch-on by the admin setting. Expect an X.X release.

## Open questions for Kai

1. **Do you agree with A for V2 and a spike for B afterwards?** Or do you want B in V2 and accept the extra months and risk?
2. **Under-18s:** do 13 to 17 year olds get DestinyAI in V2, and with which cards?
3. **Prayer card:** may the AI suggest a prayer request, or only open an empty form when a member asks?
4. **Group chats:** info cards only when someone tags `@DestinyAI`? (Recommended.)
5. **Give card:** only when the member asks about giving? (Recommended.)
6. **Model provider:** stay on AI Gateway with the OpenAI fallback, or does the data-protection review prefer one?
7. **Who owns the fixed card wording** and the no-nudging rule?
8. **Does the AI need a visible "AI chose this" line** on cards or layouts?
9. **Android:** cards for iPhone first, or both from day one?

# Destiny AI V2: composed layouts (plan)

**Status:** Draft v3 for Kai's review. **Decision (Kai, 18 Dec 2026): Option B for V2.** The model composes layouts from approved parts. The fixed cards stay, as part of the parts and as the fallback.
**Target:** V2, July to August 2027. V1 (Jan 2027) ships with DestinyAI switched off. V3 is voice calls, about Jan 2028.
**Scope:** plan only. No app code changes.

## What D1 does today, and the gap

- **Destiny One today: fixed blocks.** We hand the model a set of ready-made blocks it picks from: `event`, `sermon`, `card` (person, visit, giving, live, course, job, weather, directions, shop), `prayer`, `poll` (`D1MessageContent` in `packages/shared/src/destinyOne/types.ts`, `churchCards.ts`, `share_event` and `share_sermon` in `lib/destinyOne/assistant.server.ts`). The model chooses which block and which item. The server builds it and the app draws it the one way we designed. The model has no say over layout.
- **ChatGPT intelligent UI (7 Oct 2026, GPT-6):** per the research brief (not independently verified), the model composes its own interface inside the chat, within the host's guidelines and constraints, from a library of native streamable components. It is separate from the Apps SDK (MCP Apps), where third-party widgets run in an iframe. We are copying the first idea, not the second: no third-party code, no iframes.
- **The gap:** D1 has whole blocks. V2 needs *parts* the model can assemble into layouts nobody pre-designed, and the machinery to make that safe.

## What V2 is

The model outputs a small **layout spec** (JSON) built only from approved primitives. The server validates it and fills in real data. The app renders it with our own components and our own style tokens. The model never writes code, colours, sizes or links.

**Primitives (the model's whole vocabulary):**
- Structure: `stack`, `row`, `section`, `divider` (depth and count limits).
- Content: `heading`, `text`, `badge`, `image` (only from our own sources), `list`, `table`, `chart` (bar and line, numbers supplied by the server).
- Actions: `button` and `link`. A button carries an **action id from an allow-list** (for example `rsvp.going`, `open.event`, `open.sermon`, `give.open`), never a URL or code.
- Input: `form` with a fixed set of fields (short text, long text, choice, toggle). Submit is an allow-listed action.
- **The existing cards (event, sermon, person, prayer, info) are primitives too.** A layout can contain them, and if a layout fails validation the answer falls back to plain text plus the best matching card. That is the fallback, so no answer is ever blank.

**Style limits:** tokens only (spacing small/medium/large, emphasis normal/strong, one accent role). No colours, fonts, sizes, positions, animation or custom icons. Light/dark, Dynamic Type and the Appearance themes come from the app.

## Guardrails (all must be in code and tested before switch-on)

1. **Facts come from the server.** Dates, places, amounts, bank details and names are resolved by id on the server. The model cannot type them in.
2. **Every action goes through normal permissions.** A button calls the same API as the standard screen with the member's own session. If they could not do it normally (blocked, under 13, suspended, group paused, not a leader), the button cannot either. Same rate limits, same leaders-only names rule for RSVPs.
3. **Nothing is sent without a tap.** Forms pre-fill at most. The member reads it and taps Send. No write on the AI's say-so.
4. **Links only to `destinytees.uk`, or Safari for giving (Apple 3.2.2).** Checked when the spec is built and again when tapped. No `mailto:`, `tel:` or other schemes from the model. No payment inside the app.
5. **No private data in links or prefilled fields.** Names, emails, other members' RSVPs and chat content never go into a URL, a default or a hidden field.
6. **No nudging.** No urgency, countdowns, guilt text or pre-selected "going". Giving is shown only when the member asked about giving.
7. **Reserved looks.** Report, block, leave, "this is an AI" and system notices are reserved. Nothing the model composes may look like them. A button's label must match its action (checked by the validator against a label list per action).
8. **Everything is a message.** The exact spec is stored with the message, so it is reportable, kept for the normal retention, and visible in the safeguarding transcript as members saw it.
9. **Kill switches.** The existing `assistant_enabled` switch, plus per-primitive and per-action switches, all changeable without an app release.
10. **Untrusted text stays text.** Event descriptions, sermon titles and chat messages are passed to the model as data and can never become a button, link or action.

## Consent (decided 18 Dec 2026)

- **Under-18s consent for themselves.** The young person decides, not a parent or guardian. No parent or carer step. (This matches the existing rule: D1 is 13 and over, with the app and server refusing anyone under 13.)
- **Under-18s are opt-in.** Composed layouts are off until the young person turns them on, with a plain-language explanation of what it is (an AI composing the screen, that chats can be reviewed by the safeguarding team, that nothing is sent without a tap).
- **18 and over are opt-out.** On by default for adults, with a clear switch to turn it off in settings.
- Consent is recorded per member with a date and wording version, and can be withdrawn at any time. Withdrawing falls back to plain text answers and fixed cards.
- The foundation is in PR #235, with the setting `composed_layouts_minor_consent`, defaulting to `self`.
- **Under-18s start with the restricted set of parts and actions** (decided 18 Dec 2026), widened only after the safeguarding lead has reviewed real transcripts.
- Guardrails still apply to everyone. Consent does not relax the validator, allow-lists or safeguarding review. The DPIA must record the child's own consent and why it is appropriate, and the privacy notice must be readable by a 13 year old.

## Risks

| Risk | Why it is bigger with composed layouts | What we do |
|---|---|---|
| Deceptive patterns (fake urgency, lookalike Give or report button, label that does not match the action) | The model writes labels and arrangement | Guardrails 6 and 7, label allow-list per action, reserved looks |
| Inconsistency | Same question can look different each time | Tokens, a few approved layout patterns in the prompt, the eval set |
| Data leaks through buttons and forms | More forms and prefill | Guardrails 3 and 5, tested in code |
| Prompt injection | Untrusted text sits next to a model that shapes the screen | Guardrail 10, validator, a dedicated injection test set |
| Safeguarding and under-18s | Infinite layouts, nobody reviewed each one | Guardrail 8; under-18s are opt-in (self-consent) and get a restricted subset until the safeguarding lead signs off; group chats likewise |
| Accessibility | Layouts are new each time | Automatic checks on every spec (labels, order, focus), plus a sample reviewed by hand |
| Cost and speed | Longer prompt and output than cards | Hard per-member cap, streaming so it fills in as it is made, fall back to a card on timeout |
| Maintenance | The schema is a permanent contract | Versioned; old stored messages must always still render |

## Timeline to hit July to August 2027

Today is 18 Dec 2026. V1 launches January 2027 and will take attention. B is about 3 to 5 months of build plus sign-off (my estimate, not measured), so **work must start in January to make July**. Safety work comes first, in this order:

| When | What | Notes |
|---|---|---|
| **Jan 2027** | **Start the sign-off track:** DPIA update (AI composing screens, specs stored in transcripts, under-18s consenting for themselves), under-18 wording and opt-in screen, privacy notice wording, brief the safeguarding lead. Write the layout schema and guardrails as a spec. | Slow, mostly not code, and runs alongside everything else. If it does not start in January, July is at risk. |
| **Feb 2027** | **Safety foundation first:** schema and strict validator (drop, never repair), action allow-list and label list, link allow-list, spec storage in the transcript, the eval and prompt-injection test set. | Nothing the model can reach is built before these exist. |
| **Mar 2027** | **Renderer with read-only primitives:** structure, text, list, table, existing cards, streaming, fallback to card. Accessibility checks. | First time a composed screen appears (internal only). |
| **Apr 2027** | **Actions:** button router through the normal APIs (RSVP, open event, open sermon, give via Safari). Permission tests per action. | |
| **May 2027** | **Forms and charts:** prayer form (pre-fill, member edits, taps Send) and charts. Second safety pass: injection, leaky links, odd inputs, minors. | These are the first things to cut if behind. |
| **Jun 2027** | **Leaders' beta,** safeguarding lead review of real transcripts, fix list, DPIA signed off. | Gate: no go-live without sign-off. |
| **Jul to Aug 2027** | **Staged switch-on** by the admin setting: adults one-to-one first, then groups and under-18s only if signed off. X.X app release. | |

**What could slip without moving the date:** charts, tables, the prayer form, group chats, under-18s, Android parity, extra card types. If behind, ship adults one-to-one with read-only layouts and the safe actions (RSVP, open event, open sermon, give), and add the rest in a small release.

**What cannot slip:** the sign-off track (Jan start), validator and allow-lists before the renderer, spec storage, and the safety passes. If these are late, the date moves rather than the guardrails.

**Biggest schedule risk:** the same person doing V1 launch and the V2 foundation in Jan and Feb. A one-week spike in January on the validator is cheap and tells us whether the 3 to 5 month estimate holds.

## Fit with the V1 Church tab and RSVPs

V1 (merged) gives the screens layouts reuse: Church tab (sermons, live, give, events, Serving checklists), event RSVPs (`/one/events/rsvp`, `d1_event_rsvps`, going or maybe, counts for everyone, names for adult leaders only), the event screen and prayer messages. Rule: a layout action calls the same API as the normal screen, never a separate AI-only path. Current gap: the event card in chat is a snapshot that opens the website and has no RSVP button, so that gets built in the action step.

## Open questions for Kai

1. ~~**Under-18s:**~~ **Answered (Kai, 18 Dec 2026): under-18s consent for themselves.** See "Consent" below. **Also decided (Kai, 18 Dec 2026): under-18s get the restricted set of parts and actions at first** (read-only parts, existing cards and the safe actions, no free-text forms) until the safeguarding lead has seen real transcripts.
2. **Group chats:** composed layouts when someone tags `@DestinyAI`, where many people see one answer? (Recommended: read-only layouts and info cards only.)
3. **Prayer:** may the AI suggest a prayer request, or only open an empty form when asked? (Recommended: only when asked.)
4. **Who owns it?** Someone must own the safeguarding review, the fixed label wording and the no-nudging rule through the build.
5. **Model provider:** stay on AI Gateway with the OpenAI fallback, or does the DPIA prefer one provider? Layout quality depends on the model, so this is worth deciding early.
6. **Does the AI need a visible "AI made this" line** on composed screens?
7. **Android:** layouts on iPhone first, or both from day one? (Affects the renderer work in March.)
8. **Fallback date:** if the foundation is not signed off by June, do you want to ship fixed cards only in Jul to Aug and add layouts after? (Recommended: yes.)

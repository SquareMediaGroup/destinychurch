---
name: real-motion
description: Everything needed to make a polished video in code with Remotion, in the Real Motion style - one aggressive ease-in-out for every move, masked word reveals, things rising into place, camera punch-ins, short crossfades. Covers any kind of video - promos, launch films, ads, product demos, explainers, announcements, event teasers and recaps, social clips (vertical, square, landscape), quote and stat videos, title sequences, tutorials - plus story, visuals (real product screens, photos, footage), music, voiceover, captions, platform formats, rendering, thumbnails and delivery. Use whenever someone asks to make, edit or render a video, animation, motion graphic, promo, reel, short, intro or outro, or a video thumbnail.
---

# Real Motion

Make videos that feel expensive. One discipline runs through all of them: every move uses one
aggressive ease (slow start, very fast middle, long soft landing), things land and then hold
perfectly still, nothing drifts or bounces, and what's on screen is real (the actual product, real
photos, true numbers). The same kit makes a 6-second ad, a vertical event teaser, a 60-second
launch film or a 5-minute tutorial.

Read the reference that matches the job before you start:

| Reference | Read it for |
| --- | --- |
| [references/story.md](references/story.md) | Every kind of video: its length, structure and beats; writing the words on screen. |
| [references/motion.md](references/motion.md) | The curve, durations, choreography, type and colour. Always. |
| [references/remotion.md](references/remotion.md) | Remotion itself: project set-up, compositions, timing, assets, fonts, props, rendering. |
| [references/visuals.md](references/visuals.md) | Product screens, photos, footage, logos, icons, stock and generated images. |
| [references/sound.md](references/sound.md) | Music, sound effects, voiceover, captions and subtitles, loudness. |
| [references/formats.md](references/formats.md) | Sizes and safe areas per platform, export settings, thumbnails, delivery. |
| [references/capture.md](references/capture.md) | Filming a real app or website safely with pretend data (Playwright). |
| [references/walkthroughs.md](references/walkthroughs.md) | Tutorials and how-to videos: captured steps with a cursor, clicks and captions. |

## The kit

Copy what you need from this skill's `assets/` into the project; don't retype it.

| File | What it gives you |
| --- | --- |
| `assets/kit/theme.ts` | `EASE` (the house curve), `EASE_SOFT`, colour and font tokens to set to the brand. |
| `assets/kit/motion.tsx` | `kf()` keyframes with the house ease; `Exit`, `Rise`, `Enter`, `Stagger`; type: `RevealText`, `Headline`, `Kicker`, `Body`, `WordSwap`, `CountUp`, `Typewriter`; emphasis: `PunchIn`/`usePunch`, `Highlight`, `Cursor`; layout: `Page`, `Center`. |
| `assets/kit/media.tsx` | `KenBurns` (photo), `Footage` (video clip), `Scrim`, `LowerThird`, `QuoteCard`, `LogoReveal`, `Captions` (word by word), `Soundtrack` (music ducking under voice), `useLayout()`. |
| `assets/kit/frames.tsx` | `BrowserFrame`, `PhoneFrame`: devices drawn in code, no bezel images to license. |
| `assets/kit/ExamplePromo.tsx` | A 35 s landscape product promo: hook, problem, reveal, features, mobile, proof, CTA. |
| `assets/kit/ExampleSocial.tsx` | A 20 s vertical announcement from photos: hook, what, a person, a quote, details, logo. |
| `assets/kit/Walkthrough.tsx` | `defineWalkthrough()`: a full tutorial film from captured steps. |
| `assets/capture/record.cjs` | Playwright recorder: product stills for any video, or captured steps for tutorials. |
| `assets/capture/contact-sheet.py` | Contact sheets of captured steps. |
| `assets/capture/chapters.mjs` | YouTube chapter timestamps for a walkthrough. |

## How to make any video

1. **Brief.** Ask, or work out:
   - Who it's for, and the one thing they should remember or do.
   - Where it plays: site, YouTube, Instagram, TikTok, LinkedIn, a screen in a room, a pitch.
   - How long it is, and whether it has sound.
   - What real material exists: product, photos, footage, logo, music, voice.

   Pick the video type and its beats from [story.md](references/story.md).
2. **Words first.** Write every on-screen line, scene by scene, before any code. Cut until each
   scene says one thing in under 10 words. Read it aloud at the scene's length.
3. **Gather real material.**
   - Product screens are captured, not mocked up ([capture.md](references/capture.md)).
   - Photos and footage come from the user or properly licensed sources ([visuals.md](references/visuals.md)).
   - The logo and brand colours come from the user's own files.
   - Never invent people, quotes, customer logos or numbers.
4. **Set up the project** ([remotion.md](references/remotion.md)).
   - If the repo already has a Remotion project or video notes (a README in the video folder), read
     them and extend what's there, reusing its theme, fonts and assets.
   - Otherwise create one and copy in the kit.
   - Brand `theme.ts`: set the colours `C` and fonts `F`, and load font files locally. Keep `EASE`.
5. **Build scenes.**
   - Use a `TransitionSeries` with 8-frame fades, as in the two examples.
   - Each scene is a component wrapped in `Exit`, built from the kit's pieces, 3 to 6 s long.
   - Keep layout per shape with `useLayout()`. Lay each size out again rather than cropping.
6. **Sound** ([sound.md](references/sound.md)).
   - A licensed music bed, cut to its beat when it has one. Optionally a voiceover, with the music
     ducked under it.
   - Captions on anything social or with speech.
7. **Check before rendering.**
   - Render stills at each scene's landing frame (`npx remotion still … --frame=N`) and look at
     every one: overlaps, text touching devices, unreadable type over photos, empty or loading
     screens, typos, real personal data, the platform's safe areas.
   - Fix, then watch a full low-res render once.
8. **Render and deliver** ([formats.md](references/formats.md)).
   - Render at the platform's size with the right codec.
   - Make the thumbnail or poster, and write the description with chapters and credits.
   - Check the file with `ffprobe` and look at its first, middle and last frames.
   - Hand over the files. Claude can't post to YouTube or social platforms.

When the user wants to watch while you work, start Remotion Studio (`npx remotion studio`) and
keep it open. Render a file only when they ask for one or the job needs one.

## The motion rules (short version)

Details: [motion.md](references/motion.md).

- **One ease:** `kf()` with `EASE = bezier(0.86, 0, 0.07, 1)` for every move. No springs, bounces,
  linear moves or CSS transitions. Camera moves under other motion use `EASE_SOFT`.
- **Move, then hold perfectly still.**
- **Enter with purpose:** headlines reveal word by word from behind a mask, devices and cards rise
  from below, copy fades up 26 px.
- **Exit on its own:** each scene lifts and fades over its last 22 frames, so crossfades are 8 frames.
- **Point the eye:** punch in on what matters (1.6 to 2.2x), with nearby text faded out of its way.
- **Restraint:** light pages, one accent colour, big type with tight tracking, generous space.
  No glows, particles, lens flares, glitch effects or emoji.
- **Photos and footage** may move slowly and continuously (`KenBurns`, `Footage`), because that
  reads as camera. The type over them still follows the rules.

## Always

- **Real and true:** what's on screen is real, and every claim, number, quote and logo is
  approved by the user. Product shots use invented data, never a real person's account or
  messages. Nobody's likeness is used without permission.
- **Licensed:** music, fonts, photos, footage and icons are things the user can license. Credit
  them where the licence asks, including the description. Companies using Remotion may need a
  Remotion company licence: point the user to remotion.dev/license.
- **No renders in git:** commit the source (scenes, scripts, step lists, small stills). Never
  commit rendered videos or captured frame folders.
- **Delivery:** hand over the MP4 (or the platform's format), the thumbnail and the description
  text.

## If Remotion's own skills are installed

Remotion publishes its own agent skills (`remotion-best-practices` and its references). When they
are available, use them for API detail: 3D, Lottie, maps, light leaks, audio visualisation,
Mediabunny, Studio interactivity and Lambda. This skill covers the craft and the house style; for
any API this skill doesn't cover, check the Remotion docs.

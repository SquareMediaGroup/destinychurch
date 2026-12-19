# Real Motion: walkthroughs (tutorials and how-to videos)

A walkthrough films a real app step by step and animates it over each captured step:

- the cursor glides to its target
- it clicks, with a ripple
- the camera punches in on what matters
- a numbered caption explains the step

Around the steps there are an intro card with the chapter list, a card before each part, an outro,
an end card, a quiet music bed and a progress bar. They're made from `assets/kit/Walkthrough.tsx`
and `assets/capture/record.cjs`.

## 1. Plan

- One audience per video: a role, a feature or a first-time user. Aim for 1 to 9 minutes. Split
  anything longer.
- List every page and action in scope from the code: routes, the nav, what each button sends and
  what the server does. A script that lists a page's headings, buttons, fields and links speeds
  this up.
- Split it into parts of 3 to 8 steps, in the order someone learns them: finding your way, the
  main jobs, then the rarer ones. Each step is one click, one typed field, or one thing pointed at.

## 2. Capture

Set up a safe copy and record with `record.cjs`; see capture.md. Each `t.step(…)` records a
before frame, the typing frames, an after frame and the target box. `t.look(…)` holds a screen
with a caption. Name parts without commas.

## 3. Check

Run `python3 capture/contact-sheet.py src/walkthroughs/<id>.json public/walkthrough/<id> sheet.png 0`,
and again from 30, 60 and so on. On every sheet, look for:

- red boxes in the wrong place
- empty states, errors, spinners
- pop-ups that should have closed
- captions that don't match the screen

Re-film until clean: filming is fast and rendering is slow.

## 4. Compose

```tsx
import steps from "./walkthroughs/onboarding.json";
import { defineWalkthrough, type Step } from "./kit/Walkthrough";

const onboarding = defineWalkthrough({
  dir: "walkthrough/onboarding",
  steps: (steps as unknown as { steps: Step[] }).steps,
  kicker: "Help · Getting started",
  title: "Your first board.",
  accent: ["first"],
  blurb: "Everything step by step, in the real app.",
  outro: { title: "That's everything.", lines: ["Try it in test mode first.", "Stuck? Open Help."] },
  end: { logo: "brand/logo.svg", text: "acme.com/help" },
  music: { src: "audio/bed.mp3", volume: 0.3 },
});
// Root.tsx: <Composition id="Onboarding" component={onboarding.Component} durationInFrames={onboarding.frames} fps={30} width={1920} height={1080} />
```

- A step lasts long enough to read its caption: about 0.3 s a word, at least the step's `hold`.
- The camera eases to each target with `EASE_SOFT`, and pulls back out when a click opened a new
  page.

## 5. Publish

- **Render** at 1920x1080, CRF 18. Check the duration and a few frames.
- **Poster:** a frame from the intro.
- **Thumbnail:** formats.md.
- **Chapters:** `node capture/chapters.mjs src/walkthroughs/<id>.json`. The total it prints should
  match the composition's length.
- **Description:** what's covered, the chapters, the music credit.
- **Help page:** if the product has one, list the video there with its title, length, poster and
  who it's for. Swap in the hosted video's ID once it's uploaded.

## Re-filming

When the interface changes:

1. Edit the script and the pretend data.
2. Film the changed part with `ONLY="Part name"`.
3. Film the whole video, check, re-render, and update the poster, length and thumbnail.

A caption-only fix needs no re-filming: edit the step list. A re-upload gets a new ID, so update
every embed.

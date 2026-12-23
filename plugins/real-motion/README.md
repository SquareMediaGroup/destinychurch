# Real Motion

A Claude skill with everything needed to make polished videos in code with Remotion: promos and
launch films, ads, explainers, announcements, event teasers and recaps, social clips in every
shape, quote and stat videos, title sequences and tutorials. One motion discipline runs through
all of them: a single aggressive ease-in-out, things that land and hold still, masked word reveals,
punch-ins, short crossfades. Everything on screen is real: the product, the photos, the numbers.

The skill covers the whole job: the story for each type of video, the motion rules, Remotion
itself, visuals (product capture, photos, footage, logos), music, voiceover, captions, platform
sizes and safe areas, export settings, thumbnails and delivery. It ships a portable kit: motion
primitives, media pieces (Ken Burns photos, footage, lower thirds, quotes, logo reveal,
word-by-word captions, a soundtrack that ducks under a voice), code-drawn device frames, two
complete examples (a landscape product promo and a vertical event teaser), a tutorial engine and a
Playwright capture recorder.

Ask Claude for "a 30-second promo for …", "a vertical teaser for our event", "an intro for our
YouTube channel", "a launch video", "a tutorial video of …" or "a thumbnail for …".

## Install

**Claude Code, any repo (plugin):**

```
/plugin marketplace add SquareMediaGroup/destinychurch
/plugin install real-motion@squaremedia-tools
```

You need read access to the GitHub repo. Update later with `/plugin marketplace update`.

**Claude Code, just for you (no plugin):** copy `skills/real-motion` to `~/.claude/skills/real-motion`.

**Claude apps (claude.ai, desktop, mobile):** zip the `skills/real-motion` folder (the zip should
contain the `real-motion` folder with `SKILL.md` inside) and upload it in Settings → Capabilities →
Skills. Code execution must be on. Rendering needs Node, Remotion and a browser, so in the apps
it's best for planning, scripting and writing the scenes; render in Claude Code or locally.

## Layout

```
skills/real-motion/
  SKILL.md                  the method
  references/story.md       every type of video: length, shape, beats; hooks; writing; pace
  references/motion.md      the curve, timings, choreography, type and colour
  references/remotion.md    project set-up, compositions, timing, assets, fonts, props, rendering
  references/visuals.md     product screens, photos, footage, logos, icons, generated graphics
  references/sound.md       music, sound effects, voiceover, captions and subtitles, loudness
  references/formats.md     platform sizes and safe areas, export settings, thumbnails, delivery
  references/capture.md     filming a real app or website safely with pretend data
  references/walkthroughs.md tutorials and how-to videos
  assets/kit/               theme.ts, motion.tsx, media.tsx, frames.tsx, ExamplePromo.tsx,
                            ExampleSocial.tsx, Walkthrough.tsx
  assets/capture/           record.cjs, contact-sheet.py, chapters.mjs
```

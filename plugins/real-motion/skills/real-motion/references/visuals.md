# Real Motion: visuals

What goes on screen besides type, and how to treat it so it fits the style.

## Product screens (apps, websites, dashboards)

- Capture the real product with pretend data. See capture.md: `record.cjs` with `t.still(…)` for
  promo stills, or steps for tutorials. Never mock up UI that doesn't exist, unless the user asks
  for a concept film and it's labelled as one.
- **Show it in a frame:** `BrowserFrame` (with `url`) or `PhoneFrame`, rising into place. For
  full-bleed UI, use a rounded card with a soft shadow.
- **Sizes:** capture at 2x for crispness. Full-page captures (`fullPage: true`) let the frame's
  `scroll` tour a long page in one eased move.
- **Show the result, not the form.** Capture the empty state and the finished state, then switch
  between them on a frame, or type over a field with `Typewriter`.
- **Sequences:** for typing, loading or a list filling up, capture 3 to 6 stills and switch
  between them on set frames.
- **Point the eye with one of these per beat:** `PunchIn`, `Highlight` (a ring with the rest
  dimmed) or `Cursor` (a glide and a click ripple).

## Photos

- Use the user's own photos, or stock they have a licence for. People who can be identified need
  to have agreed to appear, especially in ads, and especially children.
- **`KenBurns`:**
  - A slow push in (1.05 → 1.15 over the scene), or a slow pull out.
  - Aim the drift (`x`, `y`) at the subject's face or the point of interest.
  - One direction per photo; alternate directions between photos.
- **Type over photos:** add a `Scrim` (gradient) on the side the type sits, white type, and keep
  type off faces.
- **Crop for each shape:** a 16:9 photo in a 9:16 frame needs `objectFit: cover` with the subject
  centred. Check every shape.
- **Prepare files:** resize to the largest size shown (about 2x the frame), JPEG quality 85.
  Giant originals slow every render.

## Footage

- **`Footage`:** muted by default. Use `start` (seconds) to trim, `playbackRate` for slow motion
  (0.5 needs 50/60 fps source to look smooth), and `fit: cover`.
- **Prepare the source:** H.264 MP4 at the size it's shown at. Convert with
  `ffmpeg -i in.mov -c:v libx264 -crf 18 -preset slow -vf scale=1920:-2 -an out.mp4`, adding `-an`
  to drop the sound if it isn't used.
- **Cut length:** 2 to 4 s per clip in promos, longer in recaps. Cut on movement, and on the beat
  when there's music.
- **Colour:** keep clips consistent. If one is warmer or darker, correct it in ffmpeg (`eq`,
  `colorbalance` filters) or leave it out.
- **Speech:** footage with someone speaking gets captions (sound.md) and a `LowerThird` the first
  time they appear.

## Logos, icons, illustration

- Use the user's own logo files, preferably SVG. For a light-on-dark version, use their white
  logo, or ask for one. Don't recolour a logo yourself unless their brand guide allows it.
- **`LogoReveal`:** scale from 0.92 and fade, then hold. No spins, no particles.
- **Icons:** one consistent set the user can license (their design system, Material Symbols,
  Lucide, Phosphor), drawn inline as SVG. Don't mix sets.
- **Integration and partner logos** are used only if the integration is real, and per that
  company's brand rules.

## Generated or drawn graphics

- **Diagrams, charts and simple shapes:** draw them in code (SVG or divs) so they animate with
  `kf`. A chart's bars or line draw on with the house ease, and the numbers count up.
- **AI-generated images or video:** only if the user wants them, never in place of real product
  UI, real people or real places, and labelled if the context needs it.
- **Backgrounds:** solid brand colours or very soft gradients. No stock "tech" backgrounds,
  bokeh, lens flares or particles.

# Real Motion: Remotion essentials

Remotion makes video from React: each frame is a render of your components at a frame number, and
the CLI turns frames into a file. Everything here is plain Remotion 4.

## Project

- **Start:** `npx create-video@latest --blank`. Or, in an existing package, add `remotion`,
  `@remotion/cli` and `@remotion/transitions` at the same exact version. Optional packages, also
  at that version:
  - `@remotion/fonts` (local fonts)
  - `@remotion/google-fonts`
  - `@remotion/media-utils` (audio data)
  - `@remotion/captions`
  - `@remotion/install-whisper-cpp` (transcription)
- **Layout:**
  - `src/index.ts`: `registerRoot(Root)`.
  - `src/Root.tsx`: every `<Composition>` (and `<Still>` for thumbnails).
  - `src/kit/`: Real Motion's kit.
  - `src/scenes/`: your scenes.
  - `public/`: assets, referenced with `staticFile("path/in/public")`.
- **Pin exact versions** (no `^`) across all `remotion` and `@remotion/*` packages. Upgrade them
  together with `npx remotion upgrade`.
- In a monorepo, give the video project its own `package.json`, and exclude it from the main
  app's lint and type check.

## Compositions and time

- `<Composition id width height fps durationInFrames component defaultProps />`. Use 30 fps
  unless there's a reason not to; 60 fps is rarely worth it for motion graphics. Use
  `<Folder>` to group compositions in Studio.
- Inside a component: `useCurrentFrame()` (relative to the enclosing `Sequence`) and
  `useVideoConfig()` (`fps`, `width`, `height`, `durationInFrames`).
- Write durations as `seconds * fps`, rounded. Keep scene lengths in one array and sum them for
  `durationInFrames`, minus the transition overlaps, as the examples do.
- **`<Sequence from durationInFrames>`** offsets time for its children. **`<Series>`** plays
  sequences back to back. **`<TransitionSeries>`** does the same, with `<TransitionSeries.Transition
  presentation={fade()} timing={linearTiming({ durationInFrames: 8 })} />` between them; each
  transition overlaps the two sequences.
- **`calculateMetadata`** on a composition sets the duration or size from props or data, for
  example the length of a voiceover file or the number of steps.

## Animation

- Everything is a pure function of the frame: `interpolate(frame, [in], [out], { easing, extrapolate… })`.
  Real Motion wraps this as `kf()` with the house ease and clamping.
- Never use CSS transitions or animations, `setTimeout`, or `Math.random()` (use `random(seed)`).
  Each frame renders independently.
- Prefer `translate`, `scale` and `opacity` (cheap to render). Avoid heavy CSS `filter` and
  `backdrop-filter` on large areas; they slow renders badly.

## Assets

- **Images:** `<Img src={staticFile("…")} />`. It waits for the image to load before rendering
  the frame. Use plain `<img>` only for remote URLs you trust.
- **Video:** `<OffthreadVideo src={staticFile("…")} trimBefore={frames} />` is frame-accurate in
  renders. Keep source clips in a sensible codec (H.264 MP4) and resolution.
- **Audio:** `<Html5Audio src volume={(f) => …} loop />`. `trimBefore` and `trimAfter` take
  frames. See sound.md for volume curves and ducking.
- **Fonts:**
  - `loadFont({ family, url: staticFile("fonts/x.woff2"), weight })` from `@remotion/fonts`, at
    module level, with the files in `public/fonts`. Renders then never depend on the network.
  - Variable fonts take a weight range (`"100 900"`).
  - `@remotion/google-fonts/<Family>` works too, but fetches at render time.
- **Data:** `import data from "./file.json"`, or fetch it in `calculateMetadata`. Don't fetch
  inside components unless you wrap it in `delayRender()`/`continueRender()`.

## Props and templates

- Give a composition a zod `schema` and `defaultProps` to make it a template: the same film for
  each product, event or language. Studio then shows editable fields.
- Render variants with `--props='{"title":"…"}'` or `--props=props.json`.

## Preview and render

- **Studio:** `npx remotion studio`. It shows every composition, with a timeline and props.
- **Video:** `npx remotion render <id> out/<file>.mp4 --codec=h264 --crf=18`.
- **Common flags:**
  - `--scale=0.5`: fast, low-res checks.
  - `--frames=0-150`: part of a video.
  - `--concurrency=50%`: limits parallel rendering.
  - `--props=…`: sets props from JSON.
  - `--browser-executable=…`: uses a browser already installed on the machine.
- **Stills:** `npx remotion still <id> out/frame.png --frame=120`, for checks, thumbnails and
  posters.
- **Codecs:**
  - `h264`: delivery, the default.
  - `h265`: smaller, but some platforms reject it.
  - `prores` with `--prores-profile=4444`: edit masters with alpha.
  - `vp9` (WebM): web loops with alpha.
  - `gif`: short UI loops, kept small.
  - `--image-format=png` with `--pixel-format=yuva444p10le`: transparency.
- **Audio-only render:** `--codec=mp3` or `aac`.
- **Speed:**
  - Big pages and many full-screen images are slow, so pre-size images to the size they're shown
    at.
  - `--concurrency` helps up to the CPU count.
  - For many renders, `@remotion/lambda` (AWS) or `@remotion/cloudrun` render in the cloud. They
    need the user's account and the Remotion licence.

## Remotion licence

Remotion is free for individuals and small teams. Companies above a size threshold need a company
licence. Check remotion.dev/license and tell the user if their organisation might need one.

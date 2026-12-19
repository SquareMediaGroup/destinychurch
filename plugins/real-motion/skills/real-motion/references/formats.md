# Real Motion: formats, export and delivery

## Sizes and safe areas

| Where | Size | Length | Safe area / notes |
| --- | --- | --- | --- |
| YouTube | 1920x1080 (or 3840x2160) | any | Keep key content away from the bottom 10% (the player controls). Chapters in the description. |
| YouTube Shorts, TikTok, Instagram Reels and Stories | 1080x1920 | under 60 s (Reels up to 90 s) | Keep text and faces out of the top 250 px and bottom 400 px, and away from the right 150 px (the like and share buttons). |
| Instagram / Facebook feed | 1080x1350 (4:5) or 1080x1080 | 15 to 60 s | 4:5 takes the most screen. Captions burned in. |
| LinkedIn | 1920x1080 or 1080x1080 | 30 to 90 s | Captions burned in, or an SRT uploaded. |
| X | 1920x1080 or 1080x1080 | under 140 s | Captions burned in. |
| Website hero | 1920x1080, silent | 10 to 30 s loop | H.264 MP4 under ~5 MB, plus WebM; a poster image; `autoplay muted loop playsinline`. |
| Presentation / event screen | 1920x1080 or the screen's size | any | Check the venue's resolution and aspect (some LED walls are odd sizes). |

- **Make each shape properly.**
  - Make a composition per shape, and lay the same scenes out again with `useLayout()`. Vertical
    gets bigger type, stacked layouts and devices shown larger.
  - Never crop a landscape render down to vertical.
- **Check the safe areas** with an overlay while building. Draw the platform's unsafe zones as
  translucent boxes behind a prop, then turn it off for render.

## Export settings

| Use | Command |
| --- | --- |
| Delivery master | `--codec=h264 --crf=18` (lower CRF = bigger, better; 16 to 20 is right) |
| Web hero loop | `--codec=h264 --crf=26 --muted`, then also `--codec=vp9` for WebM; keep under ~5 MB |
| Transparent overlay (lower thirds, logos for editors) | `--codec=prores --prores-profile=4444 --image-format=png --pixel-format=yuva444p10le` |
| GIF (short UI loop) | `--codec=gif --every-nth-frame=2 --scale=0.5` |
| Quick check | `--scale=0.5 --crf=28` |

- 30 fps for almost everything. Use 25 fps only where the venue or broadcast needs it.
- Check the result: `ffprobe -v error -show_entries format=duration:stream=codec_name,width,height -of compact out.mp4`.
- Loudness: see sound.md.

## Thumbnails and posters

- **Thumbnail:** 1280x720 (YouTube) as a `<Still>` composition, rendered with
  `npx remotion still <id> out/thumb.jpg --image-format=jpeg --jpeg-quality=92`.
  - **Left:** the subject in big type, 2 to 4 words, plus a short promise.
  - **Right:** the strongest real image, a product screen running off the edge or a face. Use one
    accent colour.
  - **Readability:** readable at phone-list size (about 320 px wide). Check by scaling it down.
  - **Series:** one design, with only the words and the image changing. Render them all from data.
  - **Name:** the file after the video's title.
- **Poster:** a still from early in the video, for embeds before playing. For a hero loop, use the
  first frame so the swap is invisible.
- **Covers for Reels and TikTok:** 1080x1920, with the title in the middle third (the grid crops
  to 4:5 or 1:1).

## Delivery

Hand over:

- the video file(s), one per platform shape
- the thumbnail, or a cover per platform
- the description text:
  - what it covers, in a sentence or two
  - chapters, for videos over 2 minutes (chapters.mjs for walkthroughs; for others, list each
    scene's start time)
  - credits: music, footage, photos, with their licence terms
  - links
- subtitle files (SRT) where useful

Claude can't upload to YouTube or social platforms; the user posts them.

Keep the source, not the renders, in git: scenes, theme, scripts, step lists and small stills. Add
rendered `out/` folders and captured frame folders to `.gitignore`.

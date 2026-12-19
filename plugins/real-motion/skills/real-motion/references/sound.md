# Real Motion: sound, voice and captions

## Music

- **Licence first.** Use tracks the user can license:
  - their own
  - a stock library they subscribe to
  - a royalty-free track whose terms they'll meet

  For Creative Commons BY, put the credit wherever the licence asks: in the video, the description
  or both. Some social platforms flag even licensed tracks, so tell the user if that's likely.
- **Fit:** the track's energy matches the brand and the platform: confident and modern for
  product films, warm for events and people stories. Avoid tracks with vocals under on-screen text
  or a voiceover.
- **Level and fades:** music alone sits at about 0.3 to 0.4 volume in Remotion. Fade in over 0.5 s
  and fade out over the last 2 to 3 s, so it ends with the film, not mid-phrase. Choose or trim the
  track so its ending lands on the last scene.
- **Cut to the beat:**
  - Find the tempo (bpm) from the track's page, or by counting.
  - One bar of 4 beats is `240 / bpm` seconds (2 s at 120 bpm).
  - Make scene lengths whole bars or half bars, and land headlines and cuts on downbeats.
- `Soundtrack` in media.tsx handles the music and voice together.

## Sound effects

- Use them sparingly and quietly:
  - a soft tick on a click (`Cursor`)
  - a whoosh under a big punch-in
  - a low hit on the logo
- Every one must be licensed. Place each in a `Sequence` at its frame, at volume 0.2 to 0.5. More
  than a few per minute feels cheap.

## Voiceover

1. **Script first.** Write it to the scene list: about 2.5 words a second for a calm read, 3 for an
   energetic one.
2. **Record or generate:** the user records it (a quiet room and a decent mic, WAV), or a
   text-to-speech service they choose and have rights to use. Never clone a real person's voice
   without their clear permission.
3. **Time the film to the voice.** Get word timings (whisper.cpp, below), then set scene lengths
   from them. Use `calculateMetadata` to read the voice file's duration.
4. **Mix:** the voice at full volume, the music ducked to about 0.1 to 0.15 under it (`Soundtrack`
   with `voiceFrom` and `voiceTo`), back up in the gaps.

## Captions and subtitles

- **Burned-in captions** (in the picture) for social and for anything with speech. Most people
  watch muted.
  - Use `Captions` from media.tsx with word timings, 3 to 5 words a page, the spoken word in the
    accent colour.
  - Placement: landscape near the bottom; portrait in the lower middle, about 1/3 up from the
    bottom, clear of the app's buttons (formats.md).
- **Getting word timings:**
  - `@remotion/install-whisper-cpp` installs whisper.cpp locally.
  - `transcribe()` returns word-level timestamps, and the same package's `toCaptions()` turns
    them into caption objects (`{ text, startMs, endMs }`, the shape `Captions` takes).
  - Check the transcript by hand: names, product terms and the organisation's spelling.
  - Without speech, write the timings by hand.
- **Subtitle files** (SRT/VTT) for YouTube, LinkedIn and accessibility: generate them from the
  same word timings. Upload them as a separate file rather than burning them in for long videos.
- **Translations:** a subtitle file per language, or a props-driven render per language with the
  on-screen text translated by someone who speaks it.

## Loudness

- Aim for about -14 LUFS integrated for web and social, with peaks under -1 dBTP.
- Measure: `ffmpeg -i out.mp4 -af loudnorm=print_format=summary -f null -`.
- Fix after render: `ffmpeg -i out.mp4 -c:v copy -af loudnorm=I=-14:TP=-1:LRA=11 -c:a aac -b:a 192k fixed.mp4`.
- For a silent hero loop, render without audio (`--muted`) so browsers autoplay it.

// Real Motion: photos, footage, people and sound. The pieces most videos need beyond type and UI:
// a slow move on a still photo, a clip of footage, a name caption, a quote, a logo reveal,
// word-by-word captions from a transcript, and a soundtrack that ducks under a voiceover.
import React from "react";
import { AbsoluteFill, Html5Audio, Img, OffthreadVideo, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, EASE_SOFT, F } from "./theme";
import { Enter, Headline, kf, useProgress } from "./motion";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** "landscape" (16:9), "portrait" (9:16, 4:5) or "square", from the composition's size. Lay scenes out per shape. */
export const useLayout = (): "landscape" | "portrait" | "square" => {
  const { width, height } = useVideoConfig();
  const r = width / height;
  return r > 1.2 ? "landscape" : r < 0.9 ? "portrait" : "square";
};

/**
 * A still photo with a slow push in (or pull out) across the whole sequence, drifting towards
 * (x, y). The one place motion is allowed to be continuous: it reads as camera, not as animation.
 */
export const KenBurns: React.FC<{ src: string; from?: number; to?: number; x?: number; y?: number; fit?: "cover" | "contain"; style?: React.CSSProperties }> = ({
  src,
  from = 1.06,
  to = 1.16,
  x = 0.5,
  y = 0.5,
  fit = "cover",
  style,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const z = interpolate(frame, [0, durationInFrames], [from, to], { ...clamp, easing: EASE_SOFT });
  return (
    <AbsoluteFill style={{ overflow: "hidden", ...style }}>
      <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: fit, scale: String(z), transformOrigin: `${x * 100}% ${y * 100}%` }} />
    </AbsoluteFill>
  );
};

/** A clip of footage from public/, trimmed (seconds), muted by default, filling the frame. */
export const Footage: React.FC<{ src: string; start?: number; volume?: number; fit?: "cover" | "contain"; playbackRate?: number; style?: React.CSSProperties }> = ({
  src,
  start = 0,
  volume = 0,
  fit = "cover",
  playbackRate = 1,
  style,
}) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: "#000", ...style }}>
      <OffthreadVideo src={staticFile(src)} trimBefore={Math.round(start * fps)} volume={volume} playbackRate={playbackRate} style={{ width: "100%", height: "100%", objectFit: fit }} />
    </AbsoluteFill>
  );
};

/** A darkening gradient so white type reads over a photo or footage. */
export const Scrim: React.FC<{ from?: "bottom" | "top" | "left"; strength?: number }> = ({ from = "bottom", strength = 0.7 }) => {
  const dir = from === "bottom" ? "to top" : from === "top" ? "to bottom" : "to right";
  return <AbsoluteFill style={{ background: `linear-gradient(${dir}, rgba(0,0,0,${strength}) 0%, rgba(0,0,0,${strength * 0.4}) 40%, rgba(0,0,0,0) 70%)` }} />;
};

/** Name and role caption for a person on screen: a bar draws, then the text rises in beside it. */
export const LowerThird: React.FC<{ name: string; role?: string; delay?: number; until?: number; dark?: boolean; style?: React.CSSProperties }> = ({ name, role, delay = 0, until, dark = true, style }) => {
  const frame = useCurrentFrame();
  const bar = kf(frame, [delay, delay + 18], [0, 1]);
  const out = until ? kf(frame, [until, until + 18], [0, 1]) : 0;
  const ink = dark ? C.white : C.ink;
  return (
    <div style={{ position: "absolute", left: 90, bottom: 110, display: "flex", gap: 22, alignItems: "stretch", opacity: 1 - out, translate: `0px ${out * 20}px`, ...style }}>
      <div style={{ width: 8, borderRadius: 4, background: C.accentBright, scale: `1 ${bar}`, transformOrigin: "bottom" }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <Enter delay={delay + 8} distance={24}>
          <div style={{ fontFamily: F.display, fontWeight: 700, fontSize: 52, letterSpacing: "-0.02em", color: ink }}>{name}</div>
        </Enter>
        {role ? (
          <Enter delay={delay + 14} distance={24}>
            <div style={{ fontFamily: F.body, fontSize: 32, color: dark ? "rgba(255,255,255,0.78)" : C.muted }}>{role}</div>
          </Enter>
        ) : null}
      </div>
    </div>
  );
};

/** A quote, revealed word by word, with who said it. */
export const QuoteCard: React.FC<{ quote: string; by: string; role?: string; size?: number; color?: string }> = ({ quote, by, role, size = 76, color = C.ink }) => {
  const words = quote.split(" ").length;
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: "0 160px", gap: 40, flexDirection: "column" }}>
      <Headline text={`“${quote}”`} size={size} stagger={3} color={color} />
      <Enter delay={14 + words * 3}>
        <div style={{ fontFamily: F.body, fontSize: 34, color: C.muted, textAlign: "center" }}>
          <span style={{ fontWeight: 700, color }}>{by}</span>
          {role ? ` · ${role}` : ""}
        </div>
      </Enter>
    </AbsoluteFill>
  );
};

/** A logo that scales up from slightly small and fades in, then holds; an optional line below. */
export const LogoReveal: React.FC<{ src: string; width: number; line?: string; delay?: number; lineColor?: string }> = ({ src, width, line, delay = 0, lineColor = C.muted }) => {
  const p = useProgress(delay, 30);
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", flexDirection: "column", gap: 34 }}>
      <Img src={staticFile(src)} style={{ width, opacity: p, scale: String(0.92 + 0.08 * p) }} />
      {line ? (
        <Enter delay={delay + 22}>
          <div style={{ fontFamily: F.label, fontWeight: 700, fontSize: 30, letterSpacing: "0.18em", textTransform: "uppercase", color: lineColor }}>{line}</div>
        </Enter>
      ) : null}
    </AbsoluteFill>
  );
};

export type CaptionWord = { text: string; startMs: number; endMs: number };

/**
 * Burned-in captions from a word-level transcript (for example from whisper.cpp, or written by
 * hand): shows `perPage` words at a time, the spoken word in the accent colour. Place it at the
 * bottom (landscape) or lower middle (portrait), clear of platform buttons.
 */
export const Captions: React.FC<{ words: CaptionWord[]; perPage?: number; size?: number; color?: string; highlight?: string; bottom?: number; style?: React.CSSProperties }> = ({
  words,
  perPage = 4,
  size = 64,
  color = C.white,
  highlight = C.accentBright,
  bottom = 140,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const current = words.findIndex((w) => ms >= w.startMs && ms < w.endMs);
  const last = words.findIndex((w) => w.startMs > ms);
  const index = current >= 0 ? current : last > 0 ? last - 1 : last === -1 ? words.length - 1 : -1;
  if (index < 0) return null;
  const page = Math.floor(index / perPage);
  const pageWords = words.slice(page * perPage, page * perPage + perPage);
  const gap = pageWords.length ? ms - pageWords[pageWords.length - 1].endMs : 0;
  if (gap > 900) return null; // a pause: clear the screen
  const pageStart = pageWords[0].startMs;
  const pop = kf(ms, [pageStart, pageStart + 160], [0, 1]);
  return (
    <div style={{ position: "absolute", left: 80, right: 80, bottom, display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: size * 0.28, rowGap: size * 0.1, opacity: pop, translate: `0px ${(1 - pop) * 16}px`, ...style }}>
      {pageWords.map((w, i) => {
        const on = ms >= w.startMs && ms < w.endMs;
        return (
          <span
            key={i}
            style={{
              fontFamily: F.display,
              fontWeight: 800,
              fontSize: size,
              letterSpacing: "-0.01em",
              color: on ? highlight : color,
              textShadow: "0 4px 18px rgba(0,0,0,0.45)",
            }}
          >
            {w.text.trim()}
          </span>
        );
      })}
    </div>
  );
};

/**
 * Music bed (looped, faded in and out) and an optional voiceover; the music dips to `duck` while
 * the voice speaks (`voiceFrom` to `voiceTo`, frames). Paths are under public/.
 */
export const Soundtrack: React.FC<{ music?: string; level?: number; voice?: string; voiceFrom?: number; voiceTo?: number; duck?: number }> = ({
  music,
  level = 0.32,
  voice,
  voiceFrom = 0,
  voiceTo,
  duck = 0.12,
}) => {
  const { durationInFrames } = useVideoConfig();
  const vEnd = voiceTo ?? durationInFrames;
  const musicVolume = (f: number) => {
    const fades = interpolate(f, [0, 15, durationInFrames - 90, durationInFrames - 1], [0, 1, 1, 0], clamp);
    const ducked = voice ? interpolate(f, [voiceFrom - 10, voiceFrom, vEnd, vEnd + 15], [level, duck, duck, level], clamp) : level;
    return fades * ducked;
  };
  return (
    <>
      {music ? <Html5Audio src={staticFile(music)} loop volume={musicVolume} /> : null}
      {voice ? <Html5Audio src={staticFile(voice)} trimBefore={0} volume={1} /> : null}
    </>
  );
};

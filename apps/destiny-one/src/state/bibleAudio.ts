// The audio Bible: one player for the whole app, so it carries on while you move
// around, and into the next chapter. Lock screen controls come from the system.

import { useSyncExternalStore } from "react";
import { Alert, Image } from "react-native";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { BIBLE_BOOKS, passageLabel, type D1BibleAudio } from "@destiny/shared";
import { api } from "@/lib/api";
import { releaseSound, SOUND, takeSound } from "@/lib/sound";

// What the lock screen shows beside the chapter.
const ARTWORK = Image.resolveAssetSource(require("../../assets/icon.png"))?.uri;
/** How far the skip buttons jump, here and on the lock screen. */
export const SKIP_SECONDS = 10;
/** Fetch the next chapter this long before the end, so it starts straight away, even with the phone locked. */
const READY_SECONDS = 25;

export const RATES = [1, 1.25, 1.5, 2, 0.8];

export interface Playing {
  chapterId: string;
  bibleId: number;
  audio: D1BibleAudio | null;
  playing: boolean;
  position: number;
  duration: number;
  rate: number;
  /** The verse being read, "JHN.3.4". */
  verse: string | null;
}

let state: Playing | null = null;
let player: AudioPlayer | null = null;
let listening: { remove: () => void } | null = null;
/** The chapter after this one, fetched before it's needed. */
let ready: { chapterId: string; bibleId: number; audio: Promise<D1BibleAudio | null> } | null = null;
/** Who this is, to lib/sound. */
const OWNER = {};
const listeners = new Set<() => void>();

function set(next: Playing | null) {
  state = next;
  for (const l of listeners) l();
}

/** The chapter before or after, across books. Null at either end of the Bible. */
export function neighbourChapter(chapterId: string, step: 1 | -1): string | null {
  const [book, n] = chapterId.split(".");
  const i = BIBLE_BOOKS.findIndex((b) => b.id === book);
  if (i < 0) return null;
  const chapter = Number(n) + step;
  if (chapter >= 1 && chapter <= BIBLE_BOOKS[i].chapters) return `${book}.${chapter}`;
  const other = BIBLE_BOOKS[i + step];
  return other ? `${other.id}.${step === 1 ? 1 : other.chapters}` : null;
}

function release() {
  listening?.remove();
  listening = null;
  if (player) {
    player.setActiveForLockScreen(false);
    player.remove();
    player = null;
  }
}

async function play(chapterId: string, bibleId: number): Promise<void> {
  const rate = state?.rate ?? 1;
  release();
  const starting: Playing = { chapterId, bibleId, audio: null, playing: false, position: 0, duration: 0, rate, verse: null };
  set(starting);
  try {
    const early = ready?.chapterId === chapterId && ready.bibleId === bibleId ? await ready.audio : null;
    ready = null;
    const audio = early ?? (await api.bibleAudio(chapterId, bibleId || undefined));
    // Stopped, or another chapter chosen, while this one was loading.
    if (state !== starting) return;
    await takeSound(OWNER, pause, SOUND.bible);
    if (state !== starting) return;
    const p = createAudioPlayer(audio.url, { updateInterval: 250 });
    player = p;
    set({ ...starting, audio, playing: true });
    listening = p.addListener("playbackStatusUpdate", (s) => {
      if (!state || player !== p) return;
      if (s.didJustFinish) {
        const next = neighbourChapter(state.chapterId, 1);
        if (next) void play(next, state.bibleId);
        else stop();
        return;
      }
      prepareNext(s.currentTime, s.duration || 0);
      const verse = audio.timings?.find((v) => s.currentTime >= v.start && s.currentTime < v.end)?.passageId ?? state.verse;
      set({ ...state, playing: s.playing, position: s.currentTime, duration: s.duration || 0, verse });
    });
    p.setPlaybackRate(rate);
    p.play();
    p.setActiveForLockScreen(true, { title: passageLabel(chapterId) ?? chapterId, artist: audio.title, albumTitle: "Destiny One", artworkUrl: ARTWORK }, { showSeekForward: true, showSeekBackward: true });
  } catch (err) {
    if (state !== starting) return;
    set(null);
    Alert.alert("Couldn't play this chapter", err instanceof Error ? err.message : "Please try again.");
  }
}

/** Near the end of a chapter, while the app is certainly still running, get the next one. */
function prepareNext(position: number, duration: number) {
  if (!state || duration <= 0 || duration - position > READY_SECONDS) return;
  const next = neighbourChapter(state.chapterId, 1);
  if (!next || (ready?.chapterId === next && ready.bibleId === state.bibleId)) return;
  const { bibleId } = state;
  ready = { chapterId: next, bibleId, audio: api.bibleAudio(next, bibleId || undefined).catch(() => null) };
}

function pause() {
  player?.pause();
}

function stop() {
  release();
  releaseSound(OWNER);
  ready = null;
  set(null);
}

export const bibleAudio = {
  play,
  stop,
  toggle() {
    if (!player || !state) return;
    if (state.playing) {
      pause();
      return;
    }
    // Something else may have had the sound since.
    const p = player;
    void takeSound(OWNER, pause, SOUND.bible).then(() => {
      if (player === p) p.play();
    });
  },
  seek(seconds: number) {
    if (player && state) void player.seekTo(Math.max(0, Math.min(seconds, state.duration || seconds)));
  },
  nextRate() {
    if (!state) return;
    const rate = RATES[(RATES.indexOf(state.rate) + 1) % RATES.length];
    player?.setPlaybackRate(rate);
    set({ ...state, rate });
  },
  skipChapter(step: 1 | -1) {
    const to = state ? neighbourChapter(state.chapterId, step) : null;
    if (state && to) void play(to, state.bibleId);
  },
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useBibleAudio(): Playing | null {
  return useSyncExternalStore(subscribe, () => state);
}

/** Whether a chapter is loaded, for things that needn't redraw as it plays. */
export function useIsListening(): boolean {
  return useSyncExternalStore(subscribe, () => state !== null);
}

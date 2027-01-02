// The podcast player: one episode at a time, for the whole app. It keeps
// playing as you move between screens and with the phone locked (lock screen
// controls), and remembers where you got to in each episode.
//
// Screens read it with usePlayer(); the player page, the mini-player and the
// lists all show the same thing.

import { useSyncExternalStore } from "react";
import { createAudioPlayer, type AudioPlayer, type AudioStatus } from "expo-audio";
import type { D1Episode } from "@destiny/shared";
import { PODCAST_HEADERS, localEpisode } from "@/lib/podcastDownloads";
import { SOUND, releaseSound, takeSound } from "@/lib/sound";
import { memberStore } from "@/state/memberStore";

export const SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;
/** Minutes, or the end of the episode. */
export type Sleep = number | "end" | null;

export interface PlayerState {
  episode: D1Episode | null;
  playing: boolean;
  loading: boolean;
  /** Seconds. */
  position: number;
  duration: number;
  speed: number;
  sleep: Sleep;
  failed: boolean;
}

interface Heard {
  position: number;
  duration: number;
  /** When, so the latest is offered first. */
  at: number;
}
const listening = memberStore<{ heard: Record<string, Heard>; speed: number }>("d1.listening.v1", { heard: {}, speed: 1 }, { backedUp: true });
export const useListening = () => listening.use().heard;

/** Started, and not finished: worth carrying on. */
export function unfinished(h: Heard | undefined): h is Heard {
  return !!h && h.position > 30 && h.duration - h.position > 45;
}

const IDLE: PlayerState = { episode: null, playing: false, loading: false, position: 0, duration: 0, speed: 1, sleep: null, failed: false };
let state = IDLE;
const listeners = new Set<() => void>();
function set(change: Partial<PlayerState>) {
  state = { ...state, ...change };
  for (const l of listeners) l();
}

const owner = {};
const SAVE_EVERY_MS = 10_000;
const MAX_HEARD = 60;
let audio: AudioPlayer | null = null;
let savedAt = 0;
let sleepTimer: ReturnType<typeof setTimeout> | null = null;
/** Each play() gets a number, so a slow one overtaken by another gives up. */
let turn = 0;

function remember() {
  const { episode, position, duration } = state;
  if (!episode || !duration) return;
  savedAt = Date.now();
  void listening.update((now) => {
    const heard = { ...now.heard, [episode.id]: { position, duration, at: Date.now() } };
    const keep = Object.entries(heard).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_HEARD);
    return { ...now, heard: Object.fromEntries(keep) };
  });
}

function onStatus(s: AudioStatus) {
  // After a failure the player goes on sending updates that look like loading. Tapping play starts afresh.
  if (!state.episode || state.failed) return;
  if (s.error) {
    set({ playing: false, loading: false, failed: true });
    remember();
    return;
  }
  const stopped = state.playing && !s.playing;
  set({ playing: s.playing, loading: !s.isLoaded || s.isBuffering, position: s.currentTime || state.position, duration: s.duration || state.duration });
  if (s.didJustFinish) {
    set({ playing: false, position: state.duration, sleep: null });
    remember();
    return;
  }
  if (stopped || (s.playing && Date.now() - savedAt > SAVE_EVERY_MS)) remember();
}

function clearSleep() {
  if (sleepTimer) clearTimeout(sleepTimer);
  sleepTimer = null;
}

function drop() {
  clearSleep();
  if (audio) {
    try {
      audio.clearLockScreenControls();
      audio.remove();
    } catch {
      // It has already gone.
    }
  }
  audio = null;
  releaseSound(owner);
}

async function resume(player: AudioPlayer) {
  await takeSound(owner, () => player.pause(), SOUND.podcast);
  player.play();
}

export const player = {
  /** Where it has got to, in seconds. */
  position: () => state.position,
  /** Plays an episode from where it was left. The one already open just carries on. */
  async play(episode: D1Episode, from?: number): Promise<void> {
    if (audio && state.episode?.id === episode.id && !state.failed) {
      if (from !== undefined) player.seek(from);
      return resume(audio);
    }
    const mine = ++turn;
    remember();
    drop();
    set({ ...IDLE, episode, loading: true, duration: episode.durationSeconds, speed: state.speed });
    const held = await listening.read();
    if (mine !== turn) return;
    const was = held.heard[episode.id];
    const start = from ?? (unfinished(was) ? was.position : 0);
    set({ position: start, speed: held.speed });
    try {
      const next = createAudioPlayer({ uri: localEpisode(episode.id) ?? episode.audioUrl, headers: PODCAST_HEADERS }, { updateInterval: 500 });
      audio = next;
      next.addListener("playbackStatusUpdate", (s) => {
        if (audio === next) onStatus(s);
      });
      if (start > 0) await next.seekTo(start);
      if (mine !== turn) return;
      next.setPlaybackRate(held.speed);
      await resume(next);
      if (mine !== turn) return;
      next.setActiveForLockScreen(
        true,
        { title: episode.title, artist: episode.speaker ?? "Destiny Church", albumTitle: "Destiny Church podcast", artworkUrl: episode.imageUrl ?? undefined },
        { showSeekForward: true, showSeekBackward: true },
      );
    } catch {
      if (mine === turn) set({ playing: false, loading: false, failed: true });
    }
  },
  toggle() {
    if (!audio || state.failed) {
      if (state.episode) void player.play(state.episode);
      return;
    }
    if (state.playing) audio.pause();
    else {
      // Finished: start again.
      if (state.duration && state.position >= state.duration - 1) player.seek(0);
      void resume(audio);
    }
  },
  seek(to: number) {
    const position = Math.max(0, Math.min(to, state.duration || to));
    set({ position });
    void audio?.seekTo(position).then(remember, () => undefined);
  },
  skip(by: number) {
    player.seek(state.position + by);
  },
  setSpeed(speed: number) {
    audio?.setPlaybackRate(speed);
    set({ speed });
    void listening.update((now) => ({ ...now, speed }));
  },
  setSleep(sleep: Sleep) {
    clearSleep();
    set({ sleep });
    // At the end of the episode it stops anyway: nothing plays after it.
    if (typeof sleep === "number") {
      sleepTimer = setTimeout(() => {
        audio?.pause();
        set({ sleep: null });
      }, sleep * 60_000);
    }
  },
  /** Closes the player altogether (the mini-player goes). */
  stop() {
    turn++;
    remember();
    drop();
    set(IDLE);
  },
};

/** Signing an account out: what they listened to goes with it. */
export function forgetListening(memberId: string) {
  listening.forget(memberId);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function usePlayer(): PlayerState {
  return useSyncExternalStore(subscribe, () => state);
}

/** Only which episode is open, for a screen that needn't redraw as it plays. */
export function useOpenEpisode(): D1Episode | null {
  return useSyncExternalStore(subscribe, () => state.episode);
}

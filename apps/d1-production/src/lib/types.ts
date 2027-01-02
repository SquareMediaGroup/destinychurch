// The shapes crates/engine sends (model.rs, node.rs, wire.rs).

export type Station = "lead" | "sound" | "screen" | "cameras" | "lights" | "photography";
export const TEAMS = ["sound", "screen", "cameras", "lights", "photography"] as const satisfies Station[];
export const STATION_NAME: Record<Station, string> = {
  lead: "Tech Lead",
  sound: "Sound",
  screen: "Screen",
  cameras: "Cameras",
  lights: "Lights",
  photography: "Photography",
};

export interface Item {
  id: number;
  name: string;
  kind: string;
  seconds: number | null;
  planned_ms: number;
  comment: string;
  people: string[];
  notes: [string, string][];
  song_key: string | null;
  cue: boolean;
  talk: boolean;
  after: boolean;
  /** What its usual cues are kept under: mostly its type. */
  cue_kind: string;
}
export interface Plan {
  id: number;
  name: string;
  date: string;
  items: Item[];
  people: Partial<Record<Station, string[]>>;
  read_ms: number;
}
export type Phase = "before" | "running" | "ended";
export type Ready = "yes" | "no";
export type TalkLength = "full" | "on_time";
export interface Done {
  item_id: number;
  started_ms: number;
  ended_ms: number;
  paused_ms: number;
  skipped: boolean;
}
export interface Position {
  phase: Phase;
  item_id: number | null;
  started_ms: number;
  paused_at: number | null;
  paused_ms: number;
  done: Done[];
  /** Added to planned times when rehearsing or running an old plan. */
  shift_ms: number;
}
export interface Cue {
  text: string;
  no_photos: boolean;
  /** Lights: seconds to fade into this look. */
  fade: number | null;
  /** Cameras: the ATEM input Go puts on the stream. */
  source?: number | null;
}
export type StationCues = Partial<Record<Station, Cue>>;
export interface Message {
  id: number;
  at_ms: number;
  from: Station | null;
  who: string;
  text: string;
}
export interface Call {
  id: number;
  at_ms: number;
  text: string;
  /** Empty means everyone. */
  to: Station[];
  seen: Station[];
}
export type When = "before" | "during" | "after";
export type Checklist = Partial<Record<When, string[]>>;
export interface Report {
  plan_id: number;
  name: string;
  date: string;
  planned_finish_ms: number;
  finished_ms: number;
  rows: { name: string; kind: string; planned: number | null; took: number; started_ms: number; skipped: boolean; loudest: number | null }[];
  calls: [number, string][];
}
export interface Device {
  id: string;
  name: string;
  station: Station | null;
  person: string;
  phone: boolean;
  online: boolean;
  address: string;
}
export interface Booth {
  rev: number;
  term: number;
  plan: Plan | null;
  at: Position;
  go_locked_until: number;
  undo: { until_ms: number } | null;
  lengths: Record<string, number>;
  talk_choice: Record<string, TalkLength>;
  ready: Partial<Record<Station, Ready>>;
  /** The item those answers are about. */
  ready_for: number | null;
  rehearsal: boolean;
  checklists: Partial<Record<Station, Checklist>>;
  ticks: Partial<Record<Station, string[]>>;
  reports: Report[];
  /** Systems the app may work, and of those the ones Go fires. */
  control: System[];
  on_go: System[];
  talk_timer: string | null;
  fired: { id: number; system: System; what: string; state: "sending" | "done" | "failed"; why: string }[];
  follow: Follow;
  tracks: Follow;
  loudest: Record<string, number>;
  sound_limit: number | null;
  patch: Record<string, string>;
  scenes: Record<string, string>;
  cues: { standard: Record<string, StationCues>; this_plan: Record<string, StationCues>; look_colours: Record<string, number>; last_time: Record<string, StationCues> };
  messages: Message[];
  call: Call | null;
  photos_held: boolean;
  bsl: boolean;
  devices: Device[];
}
export interface PlanName {
  id: number;
  name: string;
  date: string;
  time: string;
}
export interface View {
  role: "new" | "clock" | "follow";
  device: string;
  computer: string;
  station: Station | null;
  person: string;
  booth: Booth;
  offset_ms: number;
  link: { up: boolean; since_ms: number; problem: string | null };
  code: { code: string; until_ms: number } | null;
  waiting: { number: string; name: string; host: boolean }[];
  phones: [string, string][];
  address: string | null;
  source: {
    connected: boolean;
    link: string | null;
    reading: boolean;
    read_ms: number | null;
    problem: string | null;
    rota_problem: string | null;
    plans: PlanName[];
  };
  found: { name: string; address: string }[];
  can_take_over: boolean;
  not_saving: boolean;
  /** Null when there is no Screen computer, or it hasn't been tried yet. */
  stand_in_ready: boolean | null;
  gear: Gear;
  gear_setup: GearSetup;
  go_will: [System, string][];
  /** Cues Go was set to do, and can't. */
  by_hand: [System, string][];
  inputs: string[];
  midi: string[];
  /** NDI sources this computer has heard of, and why there are none. */
  pictures: string[];
  pictures_problem: string | null;
  model: "never" | "missing" | "ready" | { coming: number };
}

export type Command =
  | { do: "go"; from: number | null }
  | { do: "undo_go" }
  | { do: "back" }
  | { do: "jump"; item_id: number }
  | { do: "pause"; on: boolean }
  | { do: "start_again" }
  | { do: "talk_length"; item_id: number; choice: TalkLength }
  | { do: "hold_photos"; on: boolean }
  | { do: "bsl"; on: boolean }
  | { do: "call"; text: string; to: Station[] }
  | { do: "set_length"; item_id: number; seconds: number }
  | { do: "rehearse"; on: boolean }
  | { do: "control"; system: System; on: boolean }
  | { do: "on_go"; system: System; on: boolean }
  | { do: "talk_timer"; name: string | null }
  | { do: "sound_limit"; db: number }
  | { do: "patch"; channel: number; from: string }
  | { do: "follow" | "tracks"; mode: Follow }
  | { do: "scene"; number: number; name: string }
  | { do: "set_checklist"; station: Station; when: When; lines: string[] }
  | { do: "tick"; station: Station; line: string; on: boolean }
  | { do: "clear_call" }
  | { do: "set_standard_cue"; kind: string; station: Station; cue: Cue }
  | { do: "ready"; station: Station; state: Ready | null; item_id: number }
  | { do: "say"; station: Station; text: string }
  | { do: "seen_call"; station: Station; call_id: number }
  | { do: "look_colour"; look: string; colour: number }
  | { do: "set_cue"; item_id: number; station: Station; cue: Cue | null };

export type Ask =
  | { ask: "do"; cmd: Command }
  | { ask: "start_booth" }
  | { ask: "join"; address: string; code: string }
  | { ask: "leave" }
  | { ask: "set_me"; station: Station | null; person: string }
  | { ask: "take_over" }
  | { ask: "hand_over"; device: string }
  | { ask: "new_code" }
  | { ask: "answer_phone"; number: string; yes: boolean }
  | { ask: "remove_phone"; id: string }
  | { ask: "connect_churchsuite"; id: string; secret: string }
  | { ask: "refresh_plan" }
  | { ask: "choose_plan"; id: number }
  | { ask: "gear"; act: GearAct }
  | { ask: "gear_setup"; setup: GearSetup }
  | { ask: "find_inputs" | "find_pictures" | "get_model" }
  | { ask: "line_up"; reads: number };

// ── Gear (crates/gear, crates/engine/src/gear.rs) ───────────────────────────

export type System = "slides" | "switcher" | "cameras" | "stream" | "lights" | "desk";
export const SYSTEM_NAME: Record<System, string> = { slides: "ProPresenter", switcher: "ATEM", cameras: "PTZ cameras", stream: "OBS", lights: "Avolites", desk: "GLD-80" };
export const SYSTEMS = Object.keys(SYSTEM_NAME) as System[];
export interface Reading<T> { up: boolean; problem: string | null; data: T }
export interface Pick { id: string; name: string; on: boolean; colour: string }
export interface Slides {
  version: string;
  open_id: string;
  open_name: string;
  slides: { text: string; group: string; colour: string; enabled: boolean; notes: string; picture: number }[];
  at: number | null;
  playlist_name: string;
  entry: string;
  playlists: Pick[];
  playlist: { id: string; name: string; kind: string; opens: string }[];
  timers: { id: string; name: string; time: string; state: string }[];
  stage_message: string;
  screens_on: boolean;
  showing: boolean;
  layers: string[];
  video: { name: string; seconds: number; at: number; playing: boolean } | null;
  looks: Pick[];
  macros: Pick[];
  props: Pick[];
  clears: Pick[];
  inputs: Pick[];
  messages: { id: string; name: string; text: string; blanks: string[] }[];
  stage: { id: string; name: string; layout: string }[];
  layouts: Pick[];
}
export interface Switcher {
  model: string;
  sources: Record<string, { name: string; short: string }>;
  live: number;
  next: number;
  fading: number | null;
  fade_frames: number;
  over: Record<string, boolean>;
  keys: Record<string, boolean>;
  black: boolean;
  aux: Record<string, number>;
  macros: Record<string, string>;
  running: number | null;
  stills: Record<string, string>;
  players: Record<string, number>;
  on_air: number[];
  streaming: boolean | null;
  recording: boolean | null;
  room: number | null;
}
export interface Stream { live: boolean; reconnecting: boolean; live_seconds: number; kbps: number; lost: number; recording: boolean; record_seconds: number; disk_gb: number; cpu: number }
export interface Look { id: number; name: string; on: boolean; kind: "cue" | "list" | "chase" }
export interface Lights { version: string; show: string; looks: Look[]; dark: boolean | null; master: number | null }
export interface Channel { name: string; muted: boolean | null; db: number | null; colour: number }
export type Part = "input" | "dca" | "mix" | "fx_send" | "fx_return";
export interface Desk {
  inputs: Record<string, Channel>;
  dcas: Record<string, Channel>;
  mixes: Record<string, Channel>;
  fx_sends: Record<string, Channel>;
  fx_returns: Record<string, Channel>;
  sockets: Record<string, { name: string; phantom: boolean | null; pad: boolean | null }>;
  scene: number | null;
}
export interface Loudness { now: number; average: number; clipping: boolean; checked: boolean }
export interface Gear {
  slides: Reading<Slides> | null;
  switcher: Reading<Switcher> | null;
  stream: Reading<Stream> | null;
  lights: Reading<Lights> | null;
  desk: Reading<Desk> | null;
  cameras: { name: string; input: number; shots: string[]; reading: Reading<{ moving: boolean; shot: number | null }> }[] | null;
  loudness: Reading<Loudness> | null;
  pictures: PictureSetup[] | null;
  following: Reading<Following> | null;
  tracks: Reading<Tracks> | null;
}
/** What Playback last asked for, and why it wasn't done if it wasn't. */
export interface Tracks { last: string; song: string; at: number; left: string }
export interface PictureSetup { source: string; input: number }
export type Follow = "off" | "practice" | "on";
export interface Following { heard: string; slide: number | null; to: number | null; changes: number; song: boolean }
export interface GearSetup {
  slides: string;
  playlist: string;
  switcher: string;
  stream: string;
  stream_password?: string;
  lights: string;
  desk: string;
  desk_midi: number;
  cameras: { name: string; host: string; input: number; shots: string[] }[];
  meter: string;
  meter_channel: number;
  meter_offset: number | null;
  vocal: string;
  vocal_channel: number;
  pictures: PictureSetup[];
  /** "here" for Playback on this Mac, or a MIDI input's name. */
  tracks: string;
}
export type Layer = "audio" | "props" | "messages" | "announcements" | "slide" | "media" | "video_input";
export type SlidesAct =
  | { slides: "next" | "back" | "clear_stage" | "clear_slide" }
  | { slides: "slide"; at: number }
  | { slides: "play"; entry: string }
  | { slides: "timer" | "add_time"; id: string; seconds: number }
  | { slides: "stop_timer" | "clear_group" | "look" | "macro" | "hide_message" | "input"; id: string }
  | { slides: "stage_message"; text: string }
  | { slides: "clear"; layer: Layer }
  | { slides: "prop"; id: string; on: boolean }
  | { slides: "message"; id: string; words: [string, string][] }
  | { slides: "stage_layout"; screen: string; layout: string }
  | { slides: "video"; play: boolean };
export type SwitcherAct =
  | { atem: "next"; source: number }
  | { atem: "cut" | "fade_to_black" | "stop_macro" }
  | { atem: "fade"; frames: number | null }
  | { atem: "fade_over" | "key"; key: number; on: boolean }
  | { atem: "still"; player: number; still: number }
  | { atem: "macro"; index: number }
  | { atem: "aux"; aux: number; source: number }
  | { atem: "record" | "stream"; on: boolean };
export type GearAct =
  | { system: "slides"; act: SlidesAct }
  | { system: "switcher"; act: SwitcherAct }
  | { system: "stream"; act: { obs: "start_stream" | "end_stream" | "start_recording" | "stop_recording" } }
  | { system: "lights"; act: { titan: "play" | "release"; id: number; fade: number | null } | { titan: "step"; id: number; back: boolean } | { titan: "level"; id: number; level: number } }
  | { system: "desk"; act: { gld: "mute"; part: Part; number: number; on: boolean } | { gld: "fader"; part: Part; number: number; db: number } | { gld: "scene"; number: number } }
  | { system: "cameras"; act: [number, { ptz: "move"; pan: number; tilt: number; zoom: number } | { ptz: "shot" | "save_shot"; number: number } | { ptz: "auto_focus"; on: boolean } | { ptz: "focus"; near: boolean } | { ptz: "focus_stop" | "home" }] };

export interface PhoneItem {
  id: number;
  name: string;
  planned_ms: number;
  shot: string;
  no_photos: boolean;
  kind: string;
  seconds: number | null;
}
export interface PhoneView {
  phase: Phase;
  paused: boolean;
  now: PhoneItem | null;
  next: PhoneItem | null;
  later: PhoneItem[];
  left_ms: number | null;
  no_photos: boolean;
  call: Call | null;
  ready: Ready | null;
  messages: Message[];
  /** Stopped by hand, so it won't clear by itself. */
  held: boolean;
  others: string[];
  /** The online host's page, and whether the stream is up if anybody linked it. */
  host: boolean;
  stream: boolean | null;
}

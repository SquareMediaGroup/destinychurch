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
  rows: { name: string; kind: string; planned: number | null; took: number; started_ms: number; skipped: boolean }[];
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
  waiting: { number: string; name: string }[];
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
  | { ask: "choose_plan"; id: number };

export interface PhoneItem {
  id: number;
  name: string;
  planned_ms: number;
  shot: string;
  no_photos: boolean;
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
}

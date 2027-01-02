//! What the booth shares. One computer owns this (the clock); every other
//! computer keeps a full copy.
//!
//! Every struct here is `#[serde(default)]`, and must stay so: a new field must
//! never make last week's saved service unreadable.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Station {
    Lead,
    Sound,
    Screen,
    Cameras,
    Lights,
    Photography,
}

impl Station {
    /// The five teams that say "I'm ready" to the Tech Lead.
    pub const TEAMS: [Station; 5] = [Station::Sound, Station::Screen, Station::Cameras, Station::Lights, Station::Photography];

    pub fn label(self) -> &'static str {
        match self {
            Station::Lead => "Tech Lead",
            Station::Sound => "Sound",
            Station::Screen => "Screen",
            Station::Cameras => "Cameras",
            Station::Lights => "Lights",
            Station::Photography => "Photography",
        }
    }
}

/// One line of the running order.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Item {
    pub id: i64,
    pub name: String,
    /// The ChurchSuite type, as the church named it: "Song", "MC", "Talk".
    pub kind: String,
    /// Planned length. None for cues such as "invite congregation to stand".
    pub seconds: Option<i64>,
    /// Planned start, as a moment in time.
    pub planned_ms: i64,
    pub comment: String,
    /// First names only.
    pub people: Vec<String>,
    /// Notes ChurchSuite holds for a team: (team, note).
    pub notes: Vec<(String, String)>,
    pub song_key: Option<String>,
    /// A cue sits on the item it goes with. Go never stops on it.
    pub cue: bool,
    /// The sermon: the one item the Tech Lead may shorten to finish on time.
    #[serde(default)]
    pub talk: bool,
    /// After the service: doesn't count towards when it finishes.
    #[serde(default)]
    pub after: bool,
    /// What its usual cues are kept under. Mostly the type, but a countdown or
    /// a closing roll isn't just any Video, and a short link isn't the sermon.
    #[serde(default)]
    pub cue_kind: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Plan {
    pub id: i64,
    pub name: String,
    /// YYYY-MM-DD
    pub date: String,
    pub items: Vec<Item>,
    /// First names on today's rota, by station.
    pub people: BTreeMap<Station, Vec<String>>,
    /// When this copy was read from ChurchSuite.
    pub read_ms: i64,
}

impl Item {
    /// Before the service really begins: arrivals, the rolling slides, the countdown.
    pub fn set_up(&self) -> bool {
        let starts = |s: &str, w: &str| s.to_lowercase().replace('-', " ").starts_with(w);
        starts(&self.kind, "pre service") || starts(&self.name, "pre service") || starts(&self.name, "countdown") || starts(&self.kind, "countdown") || starts(&self.cue_kind, "before the service") || starts(&self.cue_kind, "countdown")
    }
}

impl Plan {
    /// Positions Go stops on, in order.
    pub fn stops(&self) -> Vec<usize> {
        (0..self.items.len()).filter(|&i| !self.items[i].cue).collect()
    }
    pub fn item(&self, id: i64) -> Option<&Item> {
        self.items.iter().find(|i| i.id == id)
    }
    pub fn next_stop(&self, id: i64) -> Option<&Item> {
        let at = self.items.iter().position(|i| i.id == id)?;
        self.items[at + 1..].iter().find(|i| !i.cue)
    }
    /// Where Go starts: the set-up item planned nearest to now, as plans begin
    /// hours before. Never past the first real item: a service that starts
    /// late still starts at its start. Outside the plan's times, the first.
    pub fn starting_stop(&self, now: i64) -> Option<&Item> {
        let mut stops = self.items.iter().filter(|i| !i.cue);
        let first = stops.clone().next()?;
        let end = stops.clone().filter(|i| !i.after).map(|i| i.planned_ms + i.seconds.unwrap_or(0) * 1000).max()?;
        if now < first.planned_ms || now > end {
            return Some(first);
        }
        let opening = self.opens();
        let near = stops.find(|i| (i.planned_ms - now).abs() == self.nearest(now))?;
        Some(opening.filter(|o| o.planned_ms < near.planned_ms).unwrap_or(near))
    }
    /// The first real item: after anything set-up, and after the last long gap
    /// before the talk, as a sound check isn't always labelled as one.
    fn opens(&self) -> Option<&Item> {
        const GAP_MS: i64 = 10 * 60 * 1000;
        let stops: Vec<&Item> = self.items.iter().filter(|i| !i.cue).collect();
        let talk = stops.iter().position(|i| i.talk).map_or(stops.len(), |t| t + 1);
        let end = |i: &Item| i.planned_ms + i.seconds.unwrap_or(0) * 1000;
        let from = (1..talk).rev().find(|n| !stops[*n].after && stops[*n].planned_ms - end(stops[*n - 1]) >= GAP_MS).unwrap_or(0);
        stops[from..].iter().find(|i| !i.set_up() && !i.after).copied()
    }
    /// How far planned times move if `item` starts now: not at all near the
    /// service itself, all the way when it is nowhere near.
    pub fn shift_for(&self, item: &Item, now: i64) -> i64 {
        const NEAR_MS: i64 = 2 * 60 * 60 * 1000;
        let ends = self.items.iter().map(|i| i.planned_ms + i.seconds.unwrap_or(0) * 1000).max().unwrap_or(now);
        let starts = self.items.iter().map(|i| i.planned_ms).min().unwrap_or(now);
        if now < starts - NEAR_MS || now > ends + NEAR_MS {
            now - item.planned_ms
        } else {
            0
        }
    }
    fn nearest(&self, now: i64) -> i64 {
        self.items.iter().filter(|i| !i.cue).map(|i| (i.planned_ms - now).abs()).min().unwrap_or(0)
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    #[default]
    Before,
    Running,
    Ended,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Done {
    pub item_id: i64,
    pub started_ms: i64,
    pub ended_ms: i64,
    /// Time the clock was paused while on this item.
    pub paused_ms: i64,
    /// Passed over by a jump, so it never ran.
    pub skipped: bool,
}

/// Where the service is. Small, so Undo can keep a whole copy of it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Position {
    pub phase: Phase,
    pub item_id: Option<i64>,
    pub started_ms: i64,
    pub paused_at: Option<i64>,
    pub paused_ms: i64,
    pub done: Vec<Done>,
    /// A rehearsal, or an old plan run for practice: added to every planned
    /// time, so the service counts as starting on time. 0 on the day.
    #[serde(default)]
    pub shift_ms: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TalkLength {
    Full,
    OnTime,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Ready {
    Yes,
    No,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Undo {
    pub until_ms: i64,
    pub position: Position,
    pub ready: BTreeMap<Station, Ready>,
    #[serde(with = "by_item")]
    pub lengths: BTreeMap<i64, i64>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Cue {
    pub text: String,
    /// Photography only: nobody may take photos during this item.
    #[serde(default)]
    pub no_photos: bool,
    /// Lights only: seconds to fade into this look. None when nobody has said.
    #[serde(default)]
    pub fade: Option<u16>,
    /// Cameras only: the ATEM input Go puts on the stream.
    pub source: Option<u16>,
}

pub type StationCues = BTreeMap<Station, Cue>;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct CueBook {
    /// By type, lower case: what every Song or Talk starts with.
    pub standard: BTreeMap<String, StationCues>,
    /// By item, for this plan only.
    #[serde(with = "by_item")]
    pub this_plan: BTreeMap<i64, StationCues>,
    /// Cues kept for other plans, newest last, so opening another plan and
    /// coming back loses nothing.
    #[serde(default)]
    pub other_plans: Vec<KeptCues>,
    /// What an item of this name had last time, to offer again.
    #[serde(default)]
    pub last_time: BTreeMap<String, StationCues>,
    /// The colour Lights picked for a look, by its name in lower case.
    #[serde(default)]
    pub look_colours: BTreeMap<String, u8>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct KeptCues {
    pub plan_id: i64,
    #[serde(with = "by_item")]
    pub cues: BTreeMap<i64, StationCues>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum When {
    Before,
    During,
    After,
}
/// A station's list: what to do before, during and after.
pub type Checklist = BTreeMap<When, Vec<String>>;

/// Slides that follow the singing.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Follow {
    #[default]
    Off,
    /// Listens and says when it would change the slide, and changes nothing.
    Practice,
    On,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FiredState {
    #[default]
    Sending,
    Done,
    Failed,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Fired {
    pub id: u64,
    pub system: crate::gear::System,
    pub what: String,
    pub state: FiredState,
    pub why: String,
}

/// How a service went, item by item. No names in it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Report {
    pub plan_id: i64,
    pub name: String,
    pub date: String,
    pub planned_finish_ms: i64,
    pub finished_ms: i64,
    pub rows: Vec<ReportRow>,
    /// Calls made on the spot, and when.
    pub calls: Vec<(i64, String)>,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ReportRow {
    pub name: String,
    pub kind: String,
    pub planned: Option<i64>,
    pub took: i64,
    pub started_ms: i64,
    pub skipped: bool,
    /// The loudest ten seconds, in decibels.
    pub loudest: Option<i64>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Message {
    pub id: u64,
    pub at_ms: i64,
    /// None when the app itself is speaking.
    pub from: Option<Station>,
    pub who: String,
    pub text: String,
}

/// An on-the-spot call, such as "last verse twice". It stays on every screen
/// until that station presses Got it, and the Tech Lead sees who hasn't.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Call {
    pub id: u64,
    pub at_ms: i64,
    pub text: String,
    /// Who it is for. Empty means everyone.
    #[serde(default)]
    pub to: Vec<Station>,
    pub seen: Vec<Station>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Device {
    pub id: String,
    pub name: String,
    pub station: Option<Station>,
    pub person: String,
    pub phone: bool,
    pub online: bool,
    pub address: String,
    /// Where it would answer if it ran the clock.
    #[serde(default)]
    pub port: u16,
}

/// Everything the booth shares.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Booth {
    /// Goes up with every change.
    pub rev: u64,
    /// Goes up when another computer takes over the clock. Highest wins.
    pub term: u64,
    pub plan: Option<Plan>,
    pub at: Position,
    /// Go is locked until then, so a double press does nothing.
    pub go_locked_until: i64,
    pub undo: Option<Undo>,
    /// Lengths changed on the day, by item (a shortened talk).
    #[serde(with = "by_item")]
    pub lengths: BTreeMap<i64, i64>,
    /// What the Tech Lead picked for a talk that will start late.
    #[serde(with = "by_item")]
    pub talk_choice: BTreeMap<i64, TalkLength>,
    pub ready: BTreeMap<Station, Ready>,
    /// The item those answers are about. An answer for another item starts
    /// them again, so an early "ready" can't be mistaken for a fresh one.
    #[serde(default)]
    pub ready_for: Option<i64>,
    /// A rehearsal: counts from now, locks nothing, and is wiped when it ends.
    #[serde(default)]
    pub rehearsal: bool,
    #[serde(default)]
    pub checklists: BTreeMap<Station, Checklist>,
    /// What has been ticked for this plan, by the words of the line.
    #[serde(default)]
    pub ticks: BTreeMap<Station, std::collections::BTreeSet<String>>,
    #[serde(default)]
    pub reports: Vec<Report>,
    /// Systems the app may work. All start as watch only.
    pub control: std::collections::BTreeSet<crate::gear::System>,
    /// Of those, the ones Go fires.
    pub on_go: std::collections::BTreeSet<crate::gear::System>,
    /// The ProPresenter timer the preacher sees.
    pub talk_timer: Option<String>,
    /// What the last Go sent, and how each part went.
    pub fired: Vec<Fired>,
    pub follow: Follow,
    /// The same three, for Playback's cues. Practice only shows them.
    pub tracks: Follow,
    /// The loudest ten seconds of each item so far.
    #[serde(with = "by_item")]
    pub loudest: BTreeMap<i64, i64>,
    /// The most the room should reach. None: the church's usual.
    pub sound_limit: Option<i64>,
    /// Where each desk channel comes from: "Snake 7, pulpit mic".
    #[serde(with = "by_item")]
    pub patch: BTreeMap<i64, String>,
    /// What each scene on the desk is for, by its number.
    #[serde(with = "by_item")]
    pub scenes: BTreeMap<i64, String>,
    pub cues: CueBook,
    pub messages: Vec<Message>,
    pub call: Option<Call>,
    /// Every call this service, for the report.
    #[serde(default)]
    pub calls: Vec<(i64, String)>,
    /// The Tech Lead stopped photos by hand.
    pub photos_held: bool,
    /// A BSL interpreter is signing today.
    pub bsl: bool,
    pub devices: Vec<Device>,
    pub next_id: u64,
}

/// Maps keyed by item. JSON keys are text, and inside a tagged message serde
/// won't turn them back into numbers by itself: without this, other computers
/// can't read any update once one item has a cue of its own.
mod by_item {
    use std::collections::BTreeMap;

    use serde::{de::Error, Deserialize, Deserializer, Serialize, Serializer};

    pub fn serialize<S: Serializer, V: Serialize>(map: &BTreeMap<i64, V>, s: S) -> Result<S::Ok, S::Error> {
        s.collect_map(map)
    }
    pub fn deserialize<'de, D: Deserializer<'de>, V: Deserialize<'de>>(d: D) -> Result<BTreeMap<i64, V>, D::Error> {
        BTreeMap::<String, V>::deserialize(d)?.into_iter().map(|(k, v)| Ok((k.parse().map_err(D::Error::custom)?, v))).collect()
    }
}

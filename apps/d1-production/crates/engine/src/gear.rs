//! The booth's gear, as the booth sees it. Each computer talks to the gear
//! set up on it; the clock passes what it says to everyone. Nothing is
//! controlled until the Tech Lead allows that system, and Go only fires what
//! has been switched on for it.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use d1p_gear::{atem, gld, level, obs, ptz, slides, titan, Reading};
use serde::{Deserialize, Serialize};

use crate::model::*;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum System {
    Slides,
    Switcher,
    Cameras,
    Stream,
    Lights,
    Desk,
}
impl System {
    pub fn label(self) -> &'static str {
        match self {
            System::Slides => "ProPresenter",
            System::Switcher => "ATEM",
            System::Cameras => "PTZ cameras",
            System::Stream => "OBS",
            System::Lights => "Avolites",
            System::Desk => "GLD-80",
        }
    }
}

/// What is plugged into this computer. Kept on this computer only.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct GearSetup {
    pub slides: String,
    /// The ProPresenter playlist to use, by name. Empty: whichever is open.
    pub playlist: String,
    pub switcher: String,
    pub stream: String,
    /// Kept in the computer's own password store, never in a file or a view.
    #[serde(skip_serializing)]
    pub stream_password: String,
    pub lights: String,
    pub desk: String,
    /// The MIDI channel set on the desk, 1 to 16.
    pub desk_midi: u8,
    pub cameras: Vec<CameraSetup>,
    /// The measuring microphone: an input's name, or empty for none.
    pub meter: String,
    pub meter_channel: u16,
    /// Added to the input's own number to give real decibels. None until
    /// somebody has held a real meter next to it.
    pub meter_offset: Option<f32>,
    /// The lead vocal on its own, for slides that follow the singing.
    pub vocal: String,
    pub vocal_channel: u16,
    /// Cameras whose pictures can be seen over NDI.
    pub pictures: Vec<PictureSetup>,
    /// Where Playback's MIDI cues come in: "here", or an input's name.
    pub tracks: String,
}
/// An NDI source, and the switcher input it is the same picture as.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct PictureSetup {
    pub source: String,
    pub input: u16,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct CameraSetup {
    pub name: String,
    pub host: String,
    /// The switcher input it feeds.
    pub input: u16,
    /// Names for saved shots, from shot 1.
    pub shots: Vec<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct CameraReading {
    pub name: String,
    pub input: u16,
    pub shots: Vec<String>,
    pub reading: Reading<ptz::Camera>,
}

/// The room's sound in real decibels, A-weighted.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Loudness {
    pub now: f32,
    /// Over the last ten seconds. This is the one held to the limit.
    pub average: f32,
    pub clipping: bool,
    /// False: the numbers only go up and down, they aren't decibels yet.
    pub checked: bool,
}

/// Everything the gear last said. None: not set up anywhere.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct GearState {
    pub slides: Option<Reading<slides::Slides>>,
    pub switcher: Option<Reading<atem::Switcher>>,
    pub stream: Option<Reading<obs::Stream>>,
    pub lights: Option<Reading<titan::Lights>>,
    pub desk: Option<Reading<gld::Desk>>,
    pub cameras: Option<Vec<CameraReading>>,
    pub loudness: Option<Reading<Loudness>>,
    /// Which NDI source is which camera. Each computer fetches its own pictures.
    pub pictures: Option<Vec<PictureSetup>>,
    pub following: Option<Reading<Following>>,
    pub tracks: Option<Reading<Tracks>>,
}

/// What Playback last asked for.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Tracks {
    /// In words: "Slide 5".
    pub last: String,
    /// The song it said it was starting, by its name in the playlist.
    pub song: String,
    /// When the last cue came, by the clock's time.
    pub at: i64,
    /// Why the last cue wasn't done, if it wasn't.
    pub left: String,
}

/// How following the singing is going.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Following {
    /// The last few words it thinks it heard.
    pub heard: String,
    /// The slide they belong to.
    pub slide: Option<usize>,
    /// The slide it would change to, or just has.
    pub to: Option<usize>,
    /// How many of its changes there have been, so a screen can tell them apart.
    pub changes: u32,
    /// False while nobody should be singing.
    pub song: bool,
}
impl GearState {
    /// Takes another computer's gear into the whole booth's.
    pub fn take(&mut self, from: GearState) {
        // Set up on two computers, the one that is answering wins. `owner`
        // must always agree, or presses go to a copy nobody is looking at.
        fn put<T>(to: &mut Option<Reading<T>>, from: Option<Reading<T>>) {
            if from.as_ref().is_some_and(|f| f.up || !to.as_ref().is_some_and(|t| t.up)) {
                *to = from;
            }
        }
        if from.has(System::Cameras) && (from.up(System::Cameras) || !self.up(System::Cameras)) {
            self.cameras = from.cameras;
        }
        put(&mut self.slides, from.slides);
        put(&mut self.switcher, from.switcher);
        put(&mut self.stream, from.stream);
        put(&mut self.lights, from.lights);
        put(&mut self.desk, from.desk);
        put(&mut self.loudness, from.loudness);
        put(&mut self.following, from.following);
        put(&mut self.tracks, from.tracks);
        if from.pictures.is_some() {
            self.pictures = from.pictures;
        }
    }
    pub fn up(&self, s: System) -> bool {
        match s {
            System::Slides => self.slides.as_ref().is_some_and(|r| r.up),
            System::Switcher => self.switcher.as_ref().is_some_and(|r| r.up),
            System::Cameras => self.cameras.as_ref().is_some_and(|c| c.iter().any(|c| c.reading.up)),
            System::Stream => self.stream.as_ref().is_some_and(|r| r.up),
            System::Lights => self.lights.as_ref().is_some_and(|r| r.up),
            System::Desk => self.desk.as_ref().is_some_and(|r| r.up),
        }
    }
    pub fn has(&self, s: System) -> bool {
        match s {
            System::Slides => self.slides.is_some(),
            System::Switcher => self.switcher.is_some(),
            System::Cameras => self.cameras.is_some(),
            System::Stream => self.stream.is_some(),
            System::Lights => self.lights.is_some(),
            System::Desk => self.desk.is_some(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "system", content = "act", rename_all = "snake_case")]
pub enum GearAct {
    Slides(slides::Act),
    Switcher(atem::Act),
    Stream(obs::Act),
    Lights(titan::Act),
    Desk(gld::Act),
    Cameras(usize, ptz::Act),
}
impl GearAct {
    pub fn system(&self) -> System {
        match self {
            GearAct::Slides(_) => System::Slides,
            GearAct::Switcher(_) => System::Switcher,
            GearAct::Stream(_) => System::Stream,
            GearAct::Lights(_) => System::Lights,
            GearAct::Desk(_) => System::Desk,
            GearAct::Cameras(..) => System::Cameras,
        }
    }
}

/// The connections open on this computer. Dropping one hangs up.
#[derive(Default)]
pub struct Gearbox {
    pub setup: GearSetup,
    slides: Option<Arc<slides::ProPresenter>>,
    switcher: Option<Arc<atem::Atem>>,
    stream: Option<Arc<obs::Obs>>,
    lights: Option<Arc<titan::Titan>>,
    desk: Option<Arc<gld::Gld>>,
    cameras: Vec<Arc<ptz::Ptz>>,
    meter: Option<Arc<level::Meter>>,
}

impl Gearbox {
    /// Opens what is new and leaves alone what hasn't changed.
    pub fn set(&mut self, to: GearSetup) {
        let was = std::mem::replace(&mut self.setup, to);
        let s = &self.setup;
        let on = |h: &str| !h.trim().is_empty();
        if (&was.slides, &was.playlist) != (&s.slides, &s.playlist) || self.slides.is_none() {
            self.slides = on(&s.slides).then(|| Arc::new(slides::connect(&s.slides, &s.playlist)));
        }
        if was.switcher != s.switcher || self.switcher.is_none() {
            self.switcher = on(&s.switcher).then(|| Arc::new(atem::connect(&s.switcher)));
        }
        if (&was.stream, &was.stream_password) != (&s.stream, &s.stream_password) || self.stream.is_none() {
            self.stream = on(&s.stream).then(|| Arc::new(obs::connect(&s.stream, &s.stream_password)));
        }
        if was.lights != s.lights || self.lights.is_none() {
            self.lights = on(&s.lights).then(|| Arc::new(titan::connect(&s.lights)));
        }
        if (&was.desk, was.desk_midi) != (&s.desk, s.desk_midi) || self.desk.is_none() {
            self.desk = on(&s.desk).then(|| Arc::new(gld::connect(&s.desk, s.desk_midi.max(1))));
        }
        if (&was.meter, was.meter_channel) != (&s.meter, s.meter_channel) || self.meter.is_none() {
            self.meter = on(&s.meter).then(|| Arc::new(level::connect(&s.meter, s.meter_channel)));
        }
        let hosts = |g: &GearSetup| g.cameras.iter().map(|c| c.host.clone()).collect::<Vec<_>>();
        if hosts(&was) != hosts(s) || self.cameras.len() != s.cameras.len() {
            self.cameras = s.cameras.iter().map(|c| Arc::new(ptz::connect(&c.host))).collect();
        }
    }

    pub fn state(&self) -> GearState {
        // The moment it last answered changes all the time and nobody is shown it.
        fn still<T>(mut r: Reading<T>) -> Reading<T> {
            r.heard_ms = 0;
            r
        }
        GearState {
            slides: self.slides.as_ref().map(|c| still(c.now())),
            switcher: self.switcher.as_ref().map(|c| still(c.now())),
            stream: self.stream.as_ref().map(|c| still(c.now())),
            lights: self.lights.as_ref().map(|c| still(c.now())),
            desk: self.desk.as_ref().map(|c| still(c.now())),
            following: None,
            tracks: None,
            pictures: (!self.setup.pictures.is_empty()).then(|| self.setup.pictures.clone()),
            loudness: self.meter.as_ref().map(|c| {
                let mut r = still(c.now());
                if r.up && r.data.silent {
                    (r.up, r.problem) = (false, Some("The measuring microphone is sending no sound at all. Check it is on, and that this app may use the microphone in this computer's privacy settings.".into()));
                }
                let up = self.setup.meter_offset.unwrap_or(0.0);
                let real = |v: f32| (v + up).round();
                Reading { up: r.up, problem: r.problem, heard_ms: 0, data: Loudness { now: real(r.data.raw), average: real(r.data.average), clipping: r.data.clipping, checked: self.setup.meter_offset.is_some() } }
            }),
            cameras: (!self.cameras.is_empty()).then(|| self.cameras.iter().zip(&self.setup.cameras).map(|(c, s)| CameraReading { name: s.name.clone(), input: s.input, shots: s.shots.clone(), reading: still(c.now()) }).collect()),
        }
    }

    /// What to add so the microphone agrees with a real meter reading `reads`.
    pub fn line_up(&self, reads: f32) -> Result<f32, String> {
        let r = self.meter.as_ref().ok_or("Pick the microphone first.")?.now();
        if !r.up {
            return Err(r.problem.unwrap_or("The microphone isn't answering yet.".into()));
        }
        // A quiet room, or a dead input, would line up to nonsense.
        if !(50.0..=120.0).contains(&reads) || r.data.average < -75.0 {
            return Err("Play something steady and loud, such as pink noise, then type what the meter shows.".into());
        }
        Ok(reads - r.data.average)
    }

    /// A way to carry out an act without holding on to the gearbox.
    /// It is in line before this returns. `sw` is the booth's ATEM, which may be
    /// on another computer.
    pub fn hand(&self, act: GearAct, sw: Option<&Reading<atem::Switcher>>) -> Result<std::pin::Pin<Box<dyn std::future::Future<Output = Result<(), String>> + Send>>, String> {
        macro_rules! go {
            ($c:expr, $a:expr) => {{
                let c = $c.ok_or("That isn't set up on this computer.")?;
                let wait = c.act($a);
                Ok(Box::pin(wait))
            }};
        }
        match act {
            GearAct::Slides(a) => go!(self.slides.clone(), a),
            GearAct::Switcher(a) => go!(self.switcher.clone(), a),
            GearAct::Stream(a) => go!(self.stream.clone(), a),
            GearAct::Lights(a) => go!(self.lights.clone(), a),
            GearAct::Desk(a) => go!(self.desk.clone(), a),
            GearAct::Cameras(at, a) => {
                let a = on_stream_rule(a, on_stream(self.setup.cameras.get(at).map_or(0, |c| c.input), sw))?;
                go!(self.cameras.get(at).cloned(), a)
            }
        }
    }
}

/// Whether people are watching a camera now. None: there is no telling.
pub fn on_stream(input: u16, sw: Option<&Reading<atem::Switcher>>) -> Option<bool> {
    match sw {
        // No ATEM anywhere in the booth, so nothing to be careful of.
        None => Some(false),
        Some(r) if r.up && input != 0 => Some(r.data.live == input || r.data.on_air.contains(&input)),
        Some(_) => None,
    }
}

/// A camera people are watching never swings: no saved shots, and only slow
/// moves. One that might be watched is treated the same.
pub fn on_stream_rule(a: ptz::Act, live: Option<bool>) -> Result<ptz::Act, String> {
    match (a, live) {
        (a, Some(false)) => Ok(a),
        (ptz::Act::Shot { .. } | ptz::Act::Home, Some(true)) => Err("That camera is on the stream. Cut away from it first.".into()),
        (ptz::Act::Shot { .. } | ptz::Act::Home, None) => Err("The app can't tell whether that camera is on the stream. Check the ATEM is answering and the camera's input is chosen in Gear.".into()),
        (ptz::Act::Move { pan, tilt, zoom }, _) => Ok(ptz::Act::Move { pan: pan * 0.15, tilt: tilt * 0.15, zoom: zoom * 0.15 }),
        (a, _) => Ok(a),
    }
}

/// Something Go sends to a system.
#[derive(Debug, Clone, PartialEq)]
pub struct Fire {
    pub act: GearAct,
    pub what: String,
}

/// In words, system by system.
pub type Sends = Vec<(System, String)>;

/// Cues whose system is switched on for Go, but that nothing will be sent for:
/// no look of that name, no camera picked, or the system isn't answering.
/// Somebody has to do these, and would otherwise think Go had.
pub fn by_hand(b: &Booth, g: &GearState, item: &Item, fires: &[Fire]) -> Sends {
    let sent = |s: System| fires.iter().any(|f| f.act.system() == s);
    let wanted = |s: System, station: Station| b.cue(item, station).filter(|c| !c.text.is_empty() && b.on_go.contains(&s) && g.has(s) && !sent(s));
    let mut out = vec![];
    if let Some(c) = wanted(System::Lights, Station::Lights) {
        let there = g.lights.as_ref().filter(|r| r.up).is_some_and(|r| r.data.looks.iter().any(|l| l.on && plain(&l.name) == plain(&c.text)));
        let short = item.seconds.is_some_and(|s| s < 30) && !b.cues.this_plan.get(&item.id).is_some_and(|c| c.contains_key(&Station::Lights));
        if !there && !short {
            out.push((System::Lights, c.text.clone()));
        }
    }
    if let Some(c) = wanted(System::Switcher, Station::Cameras) {
        out.push((System::Switcher, c.text.clone()));
    }
    let open = g.slides.as_ref().is_some_and(|r| r.up && r.data.showing && same_name(&item.name, &r.data.open_name));
    if let Some(c) = wanted(System::Slides, Station::Screen).filter(|_| !open) {
        out.push((System::Slides, c.text.clone()));
    }
    out
}

fn plain(s: &str) -> String {
    s.to_lowercase().chars().filter(|c| c.is_alphanumeric() || *c == ' ').collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ")
}
/// How alike a plan item's name and another system's are: 0 not the same, 3
/// letter for letter. "Carol: O Holy Night (Someone) - F" and "O Holy Night"
/// are the same song. "Prayer (Offering)" and "Prayer (Healing)" are not the
/// same prayer: brackets are only ignored when one side has none.
pub fn alike(plan: &str, other: &str) -> u8 {
    fn parts(s: &str) -> (String, String) {
        let (name, rest) = s.split_once('(').unwrap_or((s, ""));
        (plain(name), plain(rest.split(')').next().unwrap_or(rest)))
    }
    let cut = plan.split(" - ").next().unwrap_or(plan);
    let cut = cut.split_once(':').filter(|(p, _)| p.len() <= 12 && !p.chars().any(|c| c.is_ascii_digit() || c == '(')).map_or(cut, |(_, r)| r);
    let ((a, note), (b, other_note)) = (parts(cut), parts(other));
    if !plain(plan).is_empty() && plain(plan) == plain(other) {
        3
    } else if a.is_empty() || a != b {
        0
    } else if note == other_note {
        2
    } else {
        u8::from(note.is_empty() || other_note.is_empty())
    }
}
pub fn same_name(plan: &str, other: &str) -> bool {
    alike(plan, other) > 0
}
/// The closest match, and the first of any that are as close.
fn closest<'a, T>(plan: &str, all: impl Iterator<Item = &'a T>, name: impl Fn(&T) -> &str) -> Option<&'a T> {
    let mut best: Option<(u8, &T)> = None;
    for x in all {
        let n = alike(plan, name(x));
        if n > best.map_or(0, |b| b.0) {
            best = Some((n, x));
        }
    }
    best.map(|b| b.1)
}

/// What Go would send for an item, for the systems switched on. `slides` is
/// false after Undo: a song must not start again from its first slide. Names decide:
/// a playlist entry with the item's name, a look with the cue's name.
pub fn fires(b: &Booth, g: &GearState, item: &Item, slides: bool) -> Vec<Fire> {
    let mut out = vec![];
    let on = |s: System| b.control.contains(&s) && b.on_go.contains(&s);
    if let Some(r) = g.slides.as_ref().filter(|r| slides && r.up && on(System::Slides)) {
        // Already open: playing it again would jump back to the first slide.
        let open = same_name(&item.name, &r.data.open_name) && r.data.showing;
        if let Some(e) = closest(&item.name, r.data.playlist.iter().filter(|e| !open && e.kind != "header" && e.kind != "placeholder"), |e| &e.name) {
            out.push(Fire { act: GearAct::Slides(slides::Act::Play { entry: e.id.clone() }), what: format!("Open {}", e.name) });
        }
        if let (true, Some(seconds)) = (item.talk, b.lengths.get(&item.id).copied().or(item.seconds)) {
            if let Some(t) = r.data.timers.iter().find(|t| Some(&t.name) == b.talk_timer.as_ref()) {
                out.push(Fire { act: GearAct::Slides(slides::Act::Timer { id: t.id.clone(), seconds }), what: format!("{} to {}:{:02}", t.name, seconds / 60, seconds % 60) });
            }
        }
    }
    if let (Some(r), Some(cue)) = (g.switcher.as_ref().filter(|r| r.up && on(System::Switcher)), b.cue(item, Station::Cameras)) {
        if let Some((source, s)) = cue.source.and_then(|id| Some((id, r.data.sources.get(&id)?))) {
            let fade_frames = cue.fade.map(|f| f.min(10) as u8 * 25).filter(|f| *f > 0);
            out.push(Fire { act: GearAct::Switcher(atem::Act::Show { source, fade_frames }), what: format!("{} {}", if fade_frames.is_some() { "Fade to" } else { "Cut to" }, s.name) });
        }
    }
    // A few seconds isn't worth a change of look, unless it was given its own.
    let own = b.cues.this_plan.get(&item.id).is_some_and(|c| c.contains_key(&Station::Lights));
    if let (Some(r), Some(cue)) = (g.lights.as_ref().filter(|r| r.up && on(System::Lights) && (own || item.seconds.is_none_or(|s| s >= 30))), b.cue(item, Station::Lights)) {
        if let Some(l) = r.data.looks.iter().find(|l| plain(&l.name) == plain(&cue.text)) {
            // On already: playing a cue list again would move it on a step.
            if !l.on {
                out.push(Fire { act: GearAct::Lights(titan::Act::Play { id: l.id, fade: cue.fade.map(f32::from) }), what: format!("Play {}", l.name) });
            }
            // Looks the plan uses give way to the new one. Anything else that
            // is on (the BSL light, the house) was somebody's choice: leave it.
            let used: BTreeSet<String> = b.plan.iter().flat_map(|p| &p.items).filter_map(|i| b.cue(i, Station::Lights)).map(|c| plain(&c.text)).collect();
            for o in r.data.looks.iter().filter(|o| o.on && o.id != l.id && used.contains(&plain(&o.name))) {
                out.push(Fire { act: GearAct::Lights(titan::Act::Release { id: o.id, fade: cue.fade.map(f32::from) }), what: format!("Release {}", o.name) });
            }
        }
    }
    out
}

/// Whose gear is whose: a station may work its own, the Tech Lead any.
pub fn may(station: Option<Station>, s: System) -> bool {
    matches!(
        (station, s),
        (Some(Station::Lead), _) | (Some(Station::Screen), System::Slides) | (Some(Station::Cameras), System::Switcher | System::Cameras | System::Stream) | (Some(Station::Lights), System::Lights) | (Some(Station::Sound), System::Desk)
    )
}

/// Gear by the computer it is on, so one going away takes only its own with it.
pub type ByDevice = BTreeMap<String, GearState>;

/// Which playlist entry Playback means by an item number, if that can be right.
/// The numbers are typed into Playback by hand and shift when a playlist is
/// changed, so during a service it must be what is on, or one of the next few.
pub fn entry_for<'a>(b: &Booth, s: &'a slides::Slides, number: u8) -> Result<&'a slides::Entry, String> {
    let e = s.playlist.iter().find(|e| e.at + 1 == usize::from(number)).ok_or(format!("Playback asked for item {number}, and the playlist has no item {number}."))?;
    if matches!(e.kind.as_str(), "header" | "placeholder") {
        return Err(format!("Playback asked for item {number}, which is \"{}\", with no slides. Check the number in Playback.", e.name));
    }
    if b.at.phase == Phase::Running {
        let stops: Vec<&Item> = b.plan.iter().flat_map(|p| &p.items).filter(|i| !i.cue).collect();
        let here = stops.iter().position(|i| Some(i.id) == b.at.item_id).unwrap_or(0);
        if !stops.iter().skip(here).take(4).any(|i| same_name(&i.name, &e.name)) {
            return Err(format!("Playback asked for \"{}\" (item {number}), which isn't on or coming up. Check the number in Playback.", e.name));
        }
    }
    Ok(e)
}

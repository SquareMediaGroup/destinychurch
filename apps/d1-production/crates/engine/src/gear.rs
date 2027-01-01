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
}
impl GearState {
    /// Takes another computer's gear into the whole booth's.
    pub fn take(&mut self, from: GearState) {
        fn put<T>(to: &mut Option<T>, from: Option<T>) {
            if from.is_some() {
                *to = from;
            }
        }
        put(&mut self.slides, from.slides);
        put(&mut self.switcher, from.switcher);
        put(&mut self.stream, from.stream);
        put(&mut self.lights, from.lights);
        put(&mut self.desk, from.desk);
        put(&mut self.cameras, from.cameras);
        put(&mut self.loudness, from.loudness);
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
        if was.slides != s.slides || self.slides.is_none() {
            self.slides = on(&s.slides).then(|| Arc::new(slides::connect(&s.slides)));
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
            loudness: self.meter.as_ref().map(|c| {
                let r = still(c.now());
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
    pub fn hand(&self, act: GearAct) -> Result<std::pin::Pin<Box<dyn std::future::Future<Output = Result<(), String>> + Send>>, String> {
        macro_rules! go {
            ($c:expr, $a:expr) => {{
                let c = $c.ok_or("That isn't set up on this computer.")?;
                Ok(Box::pin(async move { c.act($a).await }))
            }};
        }
        match act {
            GearAct::Slides(a) => go!(self.slides.clone(), a),
            GearAct::Switcher(a) => go!(self.switcher.clone(), a),
            GearAct::Stream(a) => go!(self.stream.clone(), a),
            GearAct::Lights(a) => go!(self.lights.clone(), a),
            GearAct::Desk(a) => go!(self.desk.clone(), a),
            GearAct::Cameras(at, a) => {
                let live = self.switcher.as_ref().map(|s| s.now()).filter(|r| r.up).map(|r| r.data.on_air.contains(&self.setup.cameras.get(at).map_or(0, |c| c.input)) || r.data.live == self.setup.cameras.get(at).map_or(0, |c| c.input));
                let a = on_stream_rule(a, live.unwrap_or(false))?;
                go!(self.cameras.get(at).cloned(), a)
            }
        }
    }
}

/// A camera people are watching never swings: no saved shots, and only slow moves.
pub fn on_stream_rule(a: ptz::Act, live: bool) -> Result<ptz::Act, String> {
    match a {
        ptz::Act::Shot { .. } | ptz::Act::Home if live => Err("That camera is on the stream. Cut away from it first.".into()),
        ptz::Act::Move { pan, tilt, zoom } if live => Ok(ptz::Act::Move { pan: pan * 0.15, tilt: tilt * 0.15, zoom: zoom * 0.15 }),
        a => Ok(a),
    }
}

/// Something Go sends to a system.
#[derive(Debug, Clone, PartialEq)]
pub struct Fire {
    pub act: GearAct,
    pub what: String,
}

fn plain(s: &str) -> String {
    s.to_lowercase().chars().filter(|c| c.is_alphanumeric() || *c == ' ').collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ")
}
/// "Carol: O Holy Night (Someone) - F" and "O Holy Night" are the same song.
pub fn same_name(plan: &str, other: &str) -> bool {
    let cut = plan.split(" - ").next().unwrap_or(plan);
    let cut = cut.split('(').next().unwrap_or(cut);
    let cut = cut.split_once(':').filter(|(p, _)| p.len() <= 12 && !p.chars().any(|c| c.is_ascii_digit())).map_or(cut, |(_, r)| r);
    let (a, b) = (plain(cut), plain(other.split('(').next().unwrap_or(other)));
    !a.is_empty() && (a == b || plain(plan) == plain(other))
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
        if let Some(e) = r.data.playlist.iter().find(|e| !open && e.kind != "header" && same_name(&item.name, &e.name)) {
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
            let fade_frames = cue.fade.map(|f| (f * 25).min(250) as u8).filter(|f| *f > 0);
            out.push(Fire { act: GearAct::Switcher(atem::Act::Show { source, fade_frames }), what: format!("{} {}", if fade_frames.is_some() { "Fade to" } else { "Cut to" }, s.name) });
        }
    }
    // A few seconds isn't worth a change of look, unless it was given its own.
    let own = b.cues.this_plan.get(&item.id).is_some_and(|c| c.contains_key(&Station::Lights));
    if let (Some(r), Some(cue)) = (g.lights.as_ref().filter(|r| r.up && on(System::Lights) && (own || item.seconds.is_none_or(|s| s >= 30))), b.cue(item, Station::Lights)) {
        if let Some(l) = r.data.looks.iter().find(|l| plain(&l.name) == plain(&cue.text)) {
            out.push(Fire { act: GearAct::Lights(titan::Act::Play { id: l.id, fade: cue.fade.map(f32::from) }), what: format!("Play {}", l.name) });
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

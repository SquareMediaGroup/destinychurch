//! The rules for a live service. Pure: every function takes the time, so the
//! tests can run a whole service in a millisecond.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::cues::standard_for;
use crate::gear::System;
use crate::model::*;

pub const GO_LOCK_MS: i64 = 2_000;
pub const UNDO_MS: i64 = 10_000;
const MAX_MESSAGES: usize = 200;
const MAX_TEXT: usize = 280;
const MAX_REPORTS: usize = 12;
const MAX_KEPT_PLANS: usize = 8;
/// A shortened talk never goes below this.
const MIN_TALK_SECONDS: i64 = 60;

/// What a person can ask the booth to do.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
pub enum Command {
    /// `from` is the item the presser was looking at, so a late press that
    /// crosses another one does nothing.
    Go { from: Option<i64> },
    UndoGo,
    Back,
    Jump { item_id: i64 },
    Pause { on: bool },
    /// Clears the clock, for after a rehearsal.
    StartAgain,
    TalkLength { item_id: i64, choice: TalkLength },
    HoldPhotos { on: bool },
    Bsl { on: bool },
    /// On the spot: fills screens until Got it. `to` empty means everyone.
    Call {
        text: String,
        #[serde(default)]
        to: Vec<Station>,
    },
    /// Changes how long an item has, while it is on or before.
    SetLength { item_id: i64, seconds: i64 },
    Rehearse { on: bool },
    /// Lets the app work a system, or only watch it.
    Control { system: System, on: bool },
    /// Whether Go fires it.
    OnGo { system: System, on: bool },
    TalkTimer { name: Option<String> },
    SoundLimit { db: i64 },
    SetChecklist { station: Station, when: When, lines: Vec<String> },
    ClearCall,
    /// Changes what every item of a type starts with. None goes back to blank.
    SetStandardCue { kind: String, station: Station, cue: Cue },

    // Below: every station, for itself.
    /// Where a desk channel comes from, or what a scene is for. Sound's own.
    Patch { channel: i64, from: String },
    Scene { number: i64, name: String },
    /// Slides that follow the singing. Screen's own.
    Follow { mode: Follow },
    Tracks { mode: Follow },
    /// `item_id` is the item they are ready for, as they saw it.
    Ready { station: Station, state: Option<Ready>, item_id: i64 },
    Tick { station: Station, line: String, on: bool },
    Say { station: Station, text: String },
    /// `call_id` so Got it can't dismiss a newer call nobody has read.
    SeenCall { station: Station, call_id: u64 },
    /// Lights: the colour a look is drawn in, 0 to 7.
    LookColour { look: String, colour: u8 },
    /// Changes one item for this plan. None goes back to the standard cue.
    SetCue { item_id: i64, station: Station, cue: Option<Cue> },
}

impl Command {
    /// The station a command speaks for, or None when it is the Tech Lead's.
    pub fn station(&self) -> Option<Station> {
        match self {
            Command::Ready { station, .. } | Command::Say { station, .. } | Command::SeenCall { station, .. } | Command::Tick { station, .. } | Command::SetCue { station, .. } => Some(*station),
            Command::LookColour { .. } => Some(Station::Lights),
            Command::Patch { .. } | Command::Scene { .. } => Some(Station::Sound),
            Command::Follow { .. } | Command::Tracks { .. } => Some(Station::Screen),
            _ => None,
        }
    }
}

type Outcome = Result<(), String>;

fn clean(text: &str) -> Result<String, String> {
    let t: String = text.trim().chars().take(MAX_TEXT).collect();
    if t.is_empty() { Err("Nothing to send.".into()) } else { Ok(t) }
}

impl Booth {
    /// Does what was asked, or says why not. `who` is the person's first name,
    /// `lead` whether it came from the Tech Lead's computer.
    pub fn apply(&mut self, cmd: Command, who: &str, lead: bool, now: i64) -> Outcome {
        match cmd {
            Command::Go { from } => self.go(from, now),
            Command::UndoGo => self.undo_go(now),
            Command::Back => self.back(now),
            Command::Jump { item_id } => self.jump(item_id, now),
            Command::Pause { on } => self.pause(on, now),
            Command::StartAgain => {
                self.clear_clock();
                Ok(())
            }
            Command::TalkLength { item_id, choice } => {
                self.talk_choice.insert(item_id, choice);
                Ok(())
            }
            Command::HoldPhotos { on } => {
                self.photos_held = on;
                Ok(())
            }
            Command::Bsl { on } => {
                self.bsl = on;
                Ok(())
            }
            Command::Call { text, to } => {
                let text = clean(&text)?;
                // Kept with the messages too, so a call can be found again.
                let who_for = to.iter().map(|s| s.label()).collect::<Vec<_>>().join(", ");
                self.say(Some(Station::Lead), who, if who_for.is_empty() { text.clone() } else { format!("{who_for}: {text}") }, now);
                let id = self.id();
                self.calls.push((now, text.clone()));
                self.call = Some(Call { id, at_ms: now, text, to, seen: vec![] });
                Ok(())
            }
            Command::SetLength { item_id, seconds } => {
                if self.plan.as_ref().and_then(|p| p.item(item_id)).is_none() {
                    return Err("That item isn't in the plan any more.".into());
                }
                self.lengths.insert(item_id, seconds.clamp(MIN_TALK_SECONDS, 4 * 3600));
                Ok(())
            }
            Command::Rehearse { on } => {
                if self.at.phase == Phase::Running && !self.rehearsal {
                    return Err("The service is running. Finish it first.".into());
                }
                self.clear_clock();
                self.rehearsal = on;
                Ok(())
            }
            Command::Control { system, on } => {
                if on {
                    self.control.insert(system);
                } else {
                    // Watch only means Go leaves it alone too.
                    self.control.remove(&system);
                    self.on_go.remove(&system);
                    if system == System::Slides {
                        for f in [&mut self.follow, &mut self.tracks] {
                            if *f == Follow::On {
                                *f = Follow::Off;
                            }
                        }
                    }
                }
                Ok(())
            }
            Command::OnGo { system, on } => {
                if on && !self.control.contains(&system) {
                    return Err(format!("{} is watch only. Allow control first.", system.label()));
                }
                if on { self.on_go.insert(system) } else { self.on_go.remove(&system) };
                Ok(())
            }
            Command::SoundLimit { db } => {
                self.sound_limit = Some(db.clamp(70, 120));
                Ok(())
            }
            Command::Patch { channel, from } => keep(&mut self.patch, channel, &from, 1..=48),
            Command::Scene { number, name } => keep(&mut self.scenes, number, &name, 1..=500),
            Command::Follow { mode } | Command::Tracks { mode } if mode == Follow::On && !self.control.contains(&System::Slides) => {
                Err("ProPresenter is watch only. The Tech Lead can allow control in Gear. Practice works without it.".into())
            }
            Command::Follow { mode } => {
                self.follow = mode;
                Ok(())
            }
            Command::Tracks { mode } => {
                self.tracks = mode;
                Ok(())
            }
            Command::TalkTimer { name } => {
                self.talk_timer = name;
                Ok(())
            }
            Command::SetChecklist { station, when, lines } => {
                let lines: Vec<String> = lines.iter().filter_map(|l| clean(l).ok()).take(60).collect();
                self.checklists.entry(station).or_default().insert(when, lines);
                Ok(())
            }
            Command::Tick { station, line, on } => {
                let known = self.checklists.get(&station).is_some_and(|c| c.values().flatten().any(|l| *l == line));
                if !known {
                    return Err("That line isn't on the list any more.".into());
                }
                let row = self.ticks.entry(station).or_default();
                if on { row.insert(line) } else { row.remove(&line) };
                Ok(())
            }
            Command::ClearCall => {
                self.call = None;
                Ok(())
            }
            Command::SetStandardCue { kind, station, cue } => {
                self.cues.standard.entry(kind.to_lowercase()).or_default().insert(station, cue);
                Ok(())
            }
            Command::Ready { station, state, item_id } => {
                let next = self.plan.as_ref().and_then(|p| p.next_stop(self.at.item_id?));
                if self.at.phase == Phase::Running && next.map(|i| i.id) != Some(item_id) {
                    return Err("The service has moved on since then. Look again.".into());
                }
                if self.ready_for != Some(item_id) {
                    self.ready.clear();
                    self.ready_for = Some(item_id);
                }
                match state {
                    Some(s) => self.ready.insert(station, s),
                    None => self.ready.remove(&station),
                };
                Ok(())
            }
            Command::Say { station, text } => {
                let text = clean(&text)?;
                self.say(Some(station), who, text, now);
                Ok(())
            }
            Command::SeenCall { station, call_id } => {
                if let Some(c) = self.call.as_mut().filter(|c| c.id == call_id) {
                    if !c.seen.contains(&station) {
                        c.seen.push(station);
                    }
                }
                Ok(())
            }
            Command::LookColour { look, colour } => {
                let look = clean(&look)?.to_lowercase();
                self.cues.look_colours.insert(look, colour.min(7));
                Ok(())
            }
            Command::SetCue { item_id, station, cue } => {
                if !lead && self.at.phase == Phase::Running && !self.rehearsal {
                    return Err("Cues are locked while the service is running.".into());
                }
                self.set_cue(item_id, station, cue)
            }
        }
    }

    fn set_cue(&mut self, item_id: i64, station: Station, cue: Option<Cue>) -> Outcome {
        let name = self.plan.as_ref().and_then(|p| p.item(item_id)).ok_or("That item isn't in the plan any more.")?.name.trim().to_lowercase();
        let row = self.cues.this_plan.entry(item_id).or_default();
        match cue {
            Some(c) => {
                if !c.text.is_empty() {
                    self.cues.last_time.entry(name).or_default().insert(station, c.clone());
                }
                row.insert(station, c);
            }
            None => {
                row.remove(&station);
            }
        }
        if row.is_empty() {
            self.cues.this_plan.remove(&item_id);
        }
        Ok(())
    }

    pub fn id(&mut self) -> u64 {
        self.next_id += 1;
        self.next_id
    }

    pub fn say(&mut self, from: Option<Station>, who: &str, text: String, now: i64) {
        let id = self.id();
        self.messages.push(Message { id, at_ms: now, from, who: who.into(), text });
        let extra = self.messages.len().saturating_sub(MAX_MESSAGES);
        self.messages.drain(..extra);
    }

    pub fn say_from_host(&mut self, name: &str, text: &str, now: i64) -> Outcome {
        let text = clean(text)?;
        self.say(None, &format!("{name}, online host"), text, now);
        Ok(())
    }

    fn clear_clock(&mut self) {
        self.at = Position::default();
        self.undo = None;
        self.go_locked_until = 0;
        self.lengths.clear();
        self.talk_choice.clear();
        self.ready.clear();
        self.ready_for = None;
        self.call = None;
        self.calls.clear();
        self.fired.clear();
        self.loudest.clear();
        self.photos_held = false;
        self.rehearsal = false;
    }

    // ── Moving the service on ───────────────────────────────────────────────

    /// Only ever for the 2 seconds after a press. If the computer's time is put
    /// back, a lock "until" later than that is nonsense, and Go must work.
    fn go_locked(&self, now: i64) -> bool {
        (1..=GO_LOCK_MS).contains(&(self.go_locked_until - now))
    }

    fn go(&mut self, from: Option<i64>, now: i64) -> Outcome {
        if self.go_locked(now) {
            return Err("Go is locked for 2 seconds after each press.".into());
        }
        if from != self.at.item_id {
            return Err("The service has already moved on.".into());
        }
        let plan = self.plan.as_ref().ok_or("There is no plan to run.")?;
        let next = match self.at.phase {
            Phase::Before => {
                // Set-up that was never run through isn't worth recording as skipped.
                Some(plan.starting_stop(now).ok_or("The plan has no items.")?.id)
            }
            Phase::Running => plan.next_stop(self.at.item_id.unwrap_or_default()).map(|i| i.id),
            Phase::Ended => return Err("The service has finished.".into()),
        };
        self.move_to(next, vec![], now);
        Ok(())
    }

    fn jump(&mut self, item_id: i64, now: i64) -> Outcome {
        if self.go_locked(now) {
            return Err("Go is locked for 2 seconds after each press.".into());
        }
        let plan = self.plan.as_ref().ok_or("There is no plan to run.")?;
        let target = plan.items.iter().position(|i| i.id == item_id && !i.cue).ok_or("That item isn't in the plan.")?;
        if self.at.item_id == Some(item_id) {
            return Err("That item is already on.".into());
        }
        let here = self.at.item_id.and_then(|id| plan.items.iter().position(|i| i.id == id));
        let first = here.map_or(0, |h| h + 1);
        let skipped = if target > first { plan.items[first..target].iter().filter(|i| !i.cue).map(|i| i.id).collect() } else { vec![] };
        self.move_to(Some(item_id), skipped, now);
        Ok(())
    }

    /// `next` None finishes the service.
    fn move_to(&mut self, next: Option<i64>, skipped: Vec<i64>, now: i64) {
        self.undo = Some(Undo { until_ms: now + UNDO_MS, position: self.at.clone(), ready: self.ready.clone(), lengths: self.lengths.clone() });
        self.go_locked_until = now + GO_LOCK_MS;

        if let (Phase::Running, Some(id)) = (self.at.phase, self.at.item_id) {
            let paused = self.at.paused_ms + self.at.paused_at.map_or(0, |p| now - p);
            self.at.done.retain(|d| d.item_id != id);
            self.at.done.push(Done { item_id: id, started_ms: self.at.started_ms, ended_ms: now, paused_ms: paused, skipped: false });
        }
        for id in skipped {
            self.at.done.retain(|d| d.item_id != id);
            self.at.done.push(Done { item_id: id, started_ms: now, ended_ms: now, paused_ms: 0, skipped: true });
        }
        if let (Phase::Before, Some(plan), Some(id)) = (self.at.phase, &self.plan, next) {
            // A rehearsal always counts from its first press.
            self.at.shift_ms = plan.item(id).map_or(0, |i| if self.rehearsal { now - i.planned_ms } else { plan.shift_for(i, now) });
        }
        self.at.paused_at = None;
        self.at.paused_ms = 0;
        self.ready.clear();
        self.ready_for = None;
        // A call belongs to the moment it was made in.
        self.call = None;
        match next {
            Some(id) => {
                // Jumping back to something already done makes it current again.
                self.at.done.retain(|d| d.item_id != id);
                self.at.phase = Phase::Running;
                self.at.item_id = Some(id);
                self.at.started_ms = now;
                self.settle_talk(id, now);
            }
            None => {
                self.at.phase = Phase::Ended;
                self.at.item_id = None;
                self.write_report(now);
            }
        }
    }

    /// Kept only for real services: a rehearsal or an old plan says nothing
    /// about how long things take on a Sunday.
    fn write_report(&mut self, now: i64) {
        let Some(plan) = self.plan.as_ref().filter(|_| !self.rehearsal && self.at.shift_ms == 0) else { return };
        let row = |d: &Done| {
            let i = plan.item(d.item_id)?;
            Some(ReportRow { name: i.name.clone(), kind: i.kind.clone(), planned: i.seconds, took: if d.skipped { 0 } else { (d.ended_ms - d.started_ms - d.paused_ms) / 1000 }, started_ms: d.started_ms, skipped: d.skipped, loudest: self.loudest.get(&d.item_id).copied() })
        };
        let ends = |i: &Item| i.planned_ms + i.seconds.unwrap_or(0) * 1000;
        // The service finishes when its last real item does, not when the
        // closing roll stops.
        let finished = self.at.done.iter().filter(|d| plan.item(d.item_id).is_some_and(|i| !i.after)).map(|d| d.ended_ms).max().unwrap_or(now);
        let report = Report {
            plan_id: plan.id,
            name: plan.name.clone(),
            date: plan.date.clone(),
            planned_finish_ms: plan.items.iter().filter(|i| !i.cue && !i.after).map(ends).max().unwrap_or(now),
            finished_ms: finished,
            rows: self.at.done.iter().filter_map(row).collect(),
            calls: self.calls.clone(),
        };
        self.reports.retain(|r| r.plan_id != report.plan_id);
        self.reports.push(report);
        let extra = self.reports.len().saturating_sub(MAX_REPORTS);
        self.reports.drain(..extra);
    }

    /// A talk starting late gets its full length unless the Tech Lead chose to
    /// finish on time. Worked out at the press, so it is right to the second.
    fn settle_talk(&mut self, id: i64, now: i64) {
        let Some(item) = self.plan.as_ref().and_then(|p| p.item(id)) else { return };
        let Some(seconds) = item.seconds else { return };
        if !item.talk || self.talk_choice.get(&id) != Some(&TalkLength::OnTime) {
            return;
        }
        let late = (now - item.planned_ms - self.at.shift_ms) / 1000;
        if late > 0 {
            self.lengths.insert(id, (seconds - late).max(MIN_TALK_SECONDS));
        }
    }

    fn undo_go(&mut self, now: i64) -> Outcome {
        match self.undo.take() {
            Some(u) if now <= u.until_ms => {
                self.at = u.position;
                self.ready = u.ready;
                self.lengths = u.lengths;
                self.go_locked_until = 0;
                Ok(())
            }
            _ => Err("There is nothing to undo.".into()),
        }
    }

    /// Goes to the item before, and picks up its clock where it was: Back is
    /// for a Go that should not have happened.
    fn back(&mut self, now: i64) -> Outcome {
        if self.go_locked(now) {
            return Err("Back is locked for 2 seconds after each press.".into());
        }
        let was = Undo { until_ms: now + UNDO_MS, position: self.at.clone(), ready: self.ready.clone(), lengths: self.lengths.clone() };
        let pos = self.at.done.iter().rposition(|d| !d.skipped).ok_or("There is nothing to go back to.")?;
        let last = self.at.done[pos].clone();
        // A length worked out at that Go goes with it.
        if let Some(id) = self.at.item_id.filter(|id| self.talk_choice.contains_key(id)) {
            self.lengths.remove(&id);
        }
        // Anything skipped on the way here has not happened after all.
        self.at.done.truncate(pos);
        self.at.phase = Phase::Running;
        self.at.item_id = Some(last.item_id);
        self.at.started_ms = last.started_ms;
        self.at.paused_ms = last.paused_ms;
        self.at.paused_at = None;
        self.ready.clear();
        // A mistaken Back can throw the service a long way.
        self.undo = Some(was);
        self.go_locked_until = now + GO_LOCK_MS;
        Ok(())
    }

    fn pause(&mut self, on: bool, now: i64) -> Outcome {
        if self.at.phase != Phase::Running {
            return Err("The clock isn't running.".into());
        }
        match (on, self.at.paused_at) {
            (true, None) => self.at.paused_at = Some(now),
            (false, Some(p)) => {
                self.at.paused_ms += now - p;
                self.at.paused_at = None;
            }
            _ => {}
        }
        Ok(())
    }

    // ── The plan ────────────────────────────────────────────────────────────

    /// Takes a plan read from ChurchSuite. Returns what changed, in words, when
    /// it is a newer copy of the plan we already had.
    pub fn take_plan(&mut self, plan: Plan, now: i64) -> Result<Option<String>, String> {
        let same = self.plan.as_ref().is_some_and(|p| p.id == plan.id);
        if self.at.phase == Phase::Running && !self.rehearsal {
            return Err("The plan is locked while the service is running.".into());
        }
        for item in &plan.items {
            self.cues.standard.entry(item.cue_kind.to_lowercase()).or_insert_with(|| standard_for(&item.cue_kind));
        }
        let mut news = None;
        if same {
            news = self.plan.as_ref().and_then(|old| difference(old, &plan));
            // A cue stays with its item for as long as the item is there.
            self.cues.this_plan.retain(|id, _| plan.item(*id).is_some());
        } else {
            let kept = std::mem::take(&mut self.cues.this_plan);
            if let Some(old) = self.plan.as_ref().filter(|_| !kept.is_empty()) {
                self.cues.other_plans.push(KeptCues { plan_id: old.id, cues: kept });
            }
            if let Some(at) = self.cues.other_plans.iter().position(|k| k.plan_id == plan.id) {
                self.cues.this_plan = self.cues.other_plans.remove(at).cues;
                self.cues.this_plan.retain(|id, _| plan.item(*id).is_some());
            }
            let extra = self.cues.other_plans.len().saturating_sub(MAX_KEPT_PLANS);
            self.cues.other_plans.drain(..extra);
            self.messages.clear();
            self.ticks.clear();
            self.clear_clock();
        }
        self.plan = Some(plan);
        if let Some(n) = &news {
            self.say(None, "ChurchSuite", n.clone(), now);
        }
        Ok(news)
    }

    /// A station's cue for an item: this plan's own, or the standard one.
    pub fn cue(&self, item: &Item, station: Station) -> Option<&Cue> {
        self.cues
            .this_plan
            .get(&item.id)
            .and_then(|r| r.get(&station))
            .or_else(|| self.cues.standard.get(&item.cue_kind.to_lowercase()).and_then(|r| r.get(&station)))
            .filter(|c| !c.text.is_empty() || c.no_photos || c.source.is_some())
    }

    pub fn no_photos(&self) -> bool {
        self.photos_held
            || self
                .at
                .item_id
                .and_then(|id| self.plan.as_ref()?.item(id))
                .and_then(|i| self.cue(i, Station::Photography))
                .is_some_and(|c| c.no_photos)
    }
}

/// "Added Prayer. Moved Giving." None when nothing people would notice changed.
fn difference(old: &Plan, new: &Plan) -> Option<String> {
    let by_id = |p: &Plan| -> BTreeMap<i64, Item> { p.items.iter().map(|i| (i.id, i.clone())).collect() };
    let (a, b) = (by_id(old), by_id(new));
    let names = |ids: Vec<&Item>| ids.iter().map(|i| i.name.clone()).collect::<Vec<_>>().join(", ");
    let mut said = vec![];
    let added: Vec<&Item> = new.items.iter().filter(|i| !a.contains_key(&i.id)).collect();
    let gone: Vec<&Item> = old.items.iter().filter(|i| !b.contains_key(&i.id)).collect();
    let length: Vec<&Item> = new.items.iter().filter(|i| a.get(&i.id).is_some_and(|o| o.seconds != i.seconds)).collect();
    let words: Vec<&Item> = new.items.iter().filter(|i| a.get(&i.id).is_some_and(|o| o.name != i.name || o.comment != i.comment || o.notes != i.notes || o.people != i.people || o.song_key != i.song_key)).collect();
    let order = |p: &Plan, other: &BTreeMap<i64, Item>| p.items.iter().map(|i| i.id).filter(|id| other.contains_key(id)).collect::<Vec<_>>();
    if !added.is_empty() {
        said.push(format!("Added {}.", names(added)));
    }
    if !gone.is_empty() {
        said.push(format!("Taken out: {}.", names(gone)));
    }
    if order(old, &b) != order(new, &a) {
        said.push("The order changed.".into());
    }
    if !length.is_empty() {
        said.push(format!("New length: {}.", names(length)));
    }
    if !words.is_empty() {
        said.push(format!("New details: {}.", names(words)));
    }
    (!said.is_empty()).then(|| said.join(" "))
}

/// Notes a few words against a number. Blank forgets it.
fn keep(to: &mut std::collections::BTreeMap<i64, String>, n: i64, words: &str, may: std::ops::RangeInclusive<i64>) -> Result<(), String> {
    if !may.contains(&n) {
        return Err("The desk has no such number.".into());
    }
    let words: String = words.trim().chars().take(80).collect();
    if words.is_empty() { to.remove(&n) } else { to.insert(n, words) };
    Ok(())
}

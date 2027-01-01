//! What computers and phones say to the clock, and how they prove themselves.
//!
//! Computers share one booth key, given out once in exchange for the setup
//! code. After that the key is never sent: each side signs the other's random
//! number with it, so neither a stranger's computer nor a stranger pretending
//! to be the clock gets in. Phones get their own pass, and only see `PhoneView`.
//!
//! The link itself is not encrypted, so the booth belongs on a private network.

use hmac::{Hmac, Mac};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::booth::Command;
use crate::gear::{GearAct, GearState};
use crate::model::*;

pub fn random_hex(bytes: usize) -> String {
    let mut b = vec![0u8; bytes];
    rand::rngs::OsRng.fill_bytes(&mut b);
    hex::encode(b)
}
pub fn digest(s: &str) -> String {
    hex::encode(Sha256::digest(s.as_bytes()))
}
/// Names a booth without giving its key away.
pub fn booth_id(key: &str) -> String {
    digest(&format!("booth:{key}"))[..16].to_string()
}
fn mac(key: &str, what: &str) -> Hmac<Sha256> {
    let mut m = Hmac::<Sha256>::new_from_slice(key.as_bytes()).expect("any length works");
    m.update(what.as_bytes());
    m
}
pub fn sign(key: &str, what: &str) -> String {
    hex::encode(mac(key, what).finalize().into_bytes())
}
pub fn signed(key: &str, what: &str, signature: &str) -> bool {
    hex::decode(signature).is_ok_and(|s| mac(key, what).verify_slice(&s).is_ok())
}

/// Called out on the network every second by the computer that runs the clock.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Beacon {
    pub d1p: u8,
    pub booth: String,
    pub device: String,
    pub name: String,
    pub term: u64,
    pub port: u16,
    pub sign: String,
}
impl Beacon {
    pub fn words(&self) -> String {
        format!("beacon|{}|{}|{}|{}", self.booth, self.device, self.term, self.port)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "t", rename_all = "snake_case")]
pub enum ToClock {
    /// First time: swap the setup code for the booth key.
    Join { code: String },
    /// Every time after. `proof` signs the clock's number.
    Enter { device: String, name: String, station: Option<Station>, person: String, port: u16, nonce: String, proof: String },
    /// A phone. With a pass it comes straight back in.
    Phone {
        name: String,
        pass: Option<String>,
        /// Hosting online, rather than taking photos.
        #[serde(default)]
        host: bool,
    },
    Me { station: Option<Station>, person: String },
    /// Once a second, so a computer that has gone quiet isn't shown as here.
    Beat,
    /// Yes, this computer can run the clock.
    CanRun,
    /// What the gear on this computer says.
    Gear { state: Box<GearState> },
    GearDone { id: u64, error: Option<String> },
    Do { id: u64, cmd: Command },
    /// Work gear that is on another computer.
    Work {
        id: u64,
        act: GearAct,
        /// By the clock's time, so one that got held up is dropped, not done late.
        #[serde(default)]
        at: i64,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "t", rename_all = "snake_case")]
pub enum FromClock {
    /// `clock` is the same signed call as the beacon, so computers still find
    /// out who has Go where the network blocks broadcasts.
    Hello { nonce: String, clock: Option<Beacon> },
    Key { key: String },
    /// `proof` signs the computer's number, so it knows this is its own booth.
    Welcome { proof: String },
    State { booth: Box<Booth>, phones: Vec<PhonePass>, now: i64 },
    Beat { now: i64 },
    /// What all the booth's gear says.
    Gear { state: Box<GearState> },
    /// Work the gear on your computer.
    GearDo {
        id: u64,
        act: GearAct,
        #[serde(default)]
        at: i64,
    },
    /// Are you able to run the clock? Asked before giving it away.
    CanYou,
    /// The clock is this computer's now.
    YouRunIt,
    /// Read this number to the Tech Lead.
    Wait { number: String },
    PhoneIn { pass: String },
    PhoneState { view: Box<PhoneView>, now: i64 },
    Done { id: u64, error: Option<String> },
    No { why: String },
}

/// A phone that was let in. Only the pass's digest is kept.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PhonePass {
    pub id: String,
    pub name: String,
    pub digest: String,
    #[serde(default)]
    pub host: bool,
}

/// All a phone is sent: no other names, comments or cues. The online host's
/// has no shots, and says whether the stream is up.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhoneView {
    pub phase: Phase,
    pub paused: bool,
    pub now: Option<PhoneItem>,
    pub next: Option<PhoneItem>,
    pub later: Vec<PhoneItem>,
    /// Milliseconds left on the current item, as of this message. Negative when over.
    pub left_ms: Option<i64>,
    pub no_photos: bool,
    /// Stopped by hand, so it won't clear by itself.
    pub held: bool,
    pub call: Option<Call>,
    pub ready: Option<Ready>,
    pub messages: Vec<Message>,
    /// Where to look if this computer goes quiet, likeliest first.
    pub others: Vec<String>,
    pub host: bool,
    /// None when nobody has linked the stream.
    pub stream: Option<bool>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhoneItem {
    pub id: i64,
    pub name: String,
    pub planned_ms: i64,
    pub shot: String,
    pub no_photos: bool,
    pub kind: String,
    pub seconds: Option<i64>,
}

pub fn phone_view(b: &Booth, now: i64, others: Vec<String>, host: bool, stream: Option<bool>) -> PhoneView {
    let stops: Vec<&Item> = b.plan.iter().flat_map(|p| p.items.iter()).filter(|i| !i.cue).collect();
    let show = |i: &&Item| {
        let cue = b.cue(i, Station::Photography).filter(|_| !host);
        PhoneItem { id: i.id, name: i.name.clone(), planned_ms: i.planned_ms + b.at.shift_ms, shot: cue.map(|c| c.text.clone()).unwrap_or_default(), no_photos: cue.is_some_and(|c| c.no_photos), kind: i.kind.clone(), seconds: b.lengths.get(&i.id).copied().or(i.seconds) }
    };
    let at = b.at.item_id.and_then(|id| stops.iter().position(|i| i.id == id));
    let rest = match (b.at.phase, at) {
        (Phase::Before, _) => &stops[..],
        (Phase::Running, Some(i)) => &stops[i + 1..],
        _ => &[],
    };
    let left_ms = at.and_then(|i| {
        let length = b.lengths.get(&stops[i].id).copied().or(stops[i].seconds)?;
        Some(length * 1000 - (b.at.paused_at.unwrap_or(now) - b.at.started_ms - b.at.paused_ms))
    });
    PhoneView {
        phase: b.at.phase,
        paused: b.at.paused_at.is_some(),
        now: at.map(|i| show(&stops[i])),
        next: rest.first().map(show),
        later: rest.iter().skip(1).map(show).collect(),
        left_ms,
        no_photos: !host && b.no_photos(),
        call: b.call.clone().filter(|c| c.to.is_empty() || (!host && c.to.contains(&Station::Photography))),
        held: !host && b.photos_held,
        ready: b.ready.get(&Station::Photography).copied().filter(|_| !host),
        host,
        stream: stream.filter(|_| host),
        // By station, not by name: phones aren't sent who is serving.
        messages: b.messages.iter().rev().take(30).rev().map(|m| Message { who: m.from.map_or(m.who.clone(), |s| s.label().into()), ..m.clone() }).collect(),
        others,
    }
}

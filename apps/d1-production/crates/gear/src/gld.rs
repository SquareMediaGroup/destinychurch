//! Allen & Heath GLD: MIDI over TCP 51325, from "GLD MIDI and TCP/IP Protocol
//! V1.4". The desk tells us names and colours when asked, and mutes, faders
//! and scenes when they change. It has no way to ask "is this muted now?", so
//! a channel is `None` until it moves: not known, never guessed.

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::{interval, sleep, timeout};

use crate::{address, open, Answer, Connection, Line};

pub const PORT: u16 = 51325;
const HEAD: [u8; 8] = [0xF0, 0, 0, 0x1A, 0x50, 0x10, 0x01, 0x00];
pub const INPUTS: u8 = 48;
/// From an app, a fader never goes above this, or up by more than `STEP` at
/// once. The desk itself can always do more.
pub const TOP: f32 = 0.0;
pub const STEP: f32 = 6.0;

/// The kinds of strip, and where the protocol numbers them.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Part {
    Input,
    Dca,
    Mix,
    FxSend,
    FxReturn,
}
impl Part {
    const ALL: [(Part, u8, u8); 5] = [(Part::Input, 0x20, 48), (Part::Dca, 0x10, 16), (Part::Mix, 0x60, 20), (Part::FxReturn, 0x08, 8), (Part::FxSend, 0x00, 8)];
    /// The protocol's number for, say, DCA 3.
    pub(crate) fn code(self, number: u8) -> Option<u8> {
        Self::ALL.iter().find(|p| p.0 == self).filter(|p| (1..=p.2).contains(&number)).map(|p| p.1 + number - 1)
    }
    fn of(code: u8) -> Option<(Part, u8)> {
        Self::ALL.iter().find(|p| (p.1..p.1 + p.2).contains(&code)).map(|p| (p.0, code - p.1 + 1))
    }
}
/// Preamp sockets, as the protocol numbers them: (first code, how many, first number, name).
const SOCKETS: [(u8, u8, u8, &str); 5] = [(0x00, 24, 1, "Snake"), (0x18, 8, 1, "Snake expander"), (0x28, 8, 9, "Snake expander"), (0x20, 8, 1, "Desk expander"), (0x30, 4, 41, "Desk")];
const FADER: u8 = 0x17;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Channel {
    pub name: String,
    /// None until the desk has told us.
    pub muted: Option<bool>,
    /// Decibels, None until told. Below -54 the desk means off.
    pub db: Option<f32>,
    /// 0 off, then red, green, yellow, blue, purple, light blue, white.
    pub colour: u8,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Socket {
    pub name: String,
    /// 48 volts, for condenser mics and DI boxes. Shown, never changed here:
    /// switching it on an open channel bangs through the speakers.
    pub phantom: Option<bool>,
    pub pad: Option<bool>,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Desk {
    /// Inputs, 1 to 48.
    #[serde(with = "crate::by_number")]
    pub inputs: BTreeMap<u8, Channel>,
    #[serde(with = "crate::by_number")]
    pub dcas: BTreeMap<u8, Channel>,
    #[serde(with = "crate::by_number")]
    pub mixes: BTreeMap<u8, Channel>,
    #[serde(with = "crate::by_number")]
    pub fx_sends: BTreeMap<u8, Channel>,
    #[serde(with = "crate::by_number")]
    pub fx_returns: BTreeMap<u8, Channel>,
    /// By the protocol's number.
    #[serde(with = "crate::by_number")]
    pub sockets: BTreeMap<u8, Socket>,
    /// The last scene recalled since we connected.
    pub scene: Option<u16>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "gld", rename_all = "snake_case")]
pub enum Act {
    Mute { part: Part, number: u8, on: bool },
    Fader { part: Part, number: u8, db: f32 },
    Scene { number: u16 },
}

impl Desk {
    fn strips(&mut self, p: Part) -> &mut BTreeMap<u8, Channel> {
        match p {
            Part::Input => &mut self.inputs,
            Part::Dca => &mut self.dcas,
            Part::Mix => &mut self.mixes,
            Part::FxSend => &mut self.fx_sends,
            Part::FxReturn => &mut self.fx_returns,
        }
    }
    /// A scene can move every fader and mute without saying where to, so
    /// nothing is known again until it moves.
    fn recalled(&mut self, scene: u16) {
        self.scene = Some(scene);
        for m in [&mut self.inputs, &mut self.dcas, &mut self.mixes, &mut self.fx_sends, &mut self.fx_returns] {
            for c in m.values_mut() {
                (c.db, c.muted) = (None, None);
            }
        }
    }
    fn strip(&mut self, code: u8) -> Option<&mut Channel> {
        let (p, n) = Part::of(code)?;
        Some(self.strips(p).entry(n).or_default())
    }
}

pub type Gld = Connection<Desk, Act>;

/// `midi` is the MIDI channel set on the desk, 1 to 16.
pub fn connect(host: &str, midi: u8) -> Gld {
    let to = address(host, PORT);
    open(move |line| run(to, midi.clamp(1, 16) - 1, line))
}

/// 00 to 7F is minus infinity to +10 dB, in the steps the document tables.
pub fn to_db(v: u8) -> f32 {
    (f32::from(v) / 127.0 * 64.0 - 54.0).clamp(-54.0, 10.0)
}

/// MIDI, put back together from however the network cut it up.
#[derive(Default)]
pub(crate) struct Midi {
    status: u8,
    data: Vec<u8>,
    sysex: Option<Vec<u8>>,
}
impl Midi {
    pub fn feed(&mut self, b: u8) -> Option<Vec<u8>> {
        if b >= 0xF8 {
            return None; // real-time, can land anywhere
        }
        if let Some(s) = &mut self.sysex {
            s.push(b);
            if b == 0xF7 || s.len() > 64 {
                return self.sysex.take();
            }
            return None;
        }
        if b == 0xF0 {
            self.sysex = Some(vec![b]);
            return None;
        }
        if b & 0x80 != 0 {
            self.status = b;
            self.data.clear();
            return None;
        }
        self.data.push(b);
        let need = if matches!(self.status & 0xF0, 0xC0 | 0xD0) { 1 } else { 2 };
        if self.status == 0 || self.data.len() < need {
            return None;
        }
        // Running status: the next data bytes belong to the same kind.
        let mut m = vec![self.status];
        m.append(&mut self.data);
        Some(m)
    }
}

#[derive(Default)]
struct Ear {
    channel: u8,
    parameter: u8,
    bank: u8,
}
impl Ear {
    fn hear(&mut self, m: &[u8], n: u8, d: &mut Desk) {
        if m[0] == 0xF0 {
            if m.len() > 11 && m[..8] == HEAD && m[8] & 0x0F == n {
                let (code, v) = (m[10], m[11]);
                match m[9] {
                    0x02 => if let Some(c) = d.strip(code) {
                        c.name = String::from_utf8_lossy(&m[11..m.len() - 1]).trim_matches(|c: char| c == '\0' || c.is_whitespace()).to_string();
                    },
                    0x05 if m.len() == 13 => if let Some(c) = d.strip(code) { c.colour = v.min(7) },
                    0x08 | 0x0B if m.len() == 13 => if let Some(s) = socket(code) {
                        let s = d.sockets.entry(code).or_insert(s);
                        if m[9] == 0x08 { s.pad = Some(v >= 0x40) } else { s.phantom = Some(v >= 0x40) }
                    },
                    _ => {}
                }
            }
            return;
        }
        if m[0] & 0x0F != n {
            return;
        }
        match (m[0] & 0xF0, m) {
            // Velocity 0 is only the end of a press.
            (0x90, [_, ch, v]) if *v > 0 => {
                if let Some(c) = d.strip(*ch) {
                    c.muted = Some(*v >= 0x40);
                }
            }
            (0xB0, [_, 0x63, ch]) => self.channel = *ch,
            (0xB0, [_, 0x62, p]) => self.parameter = *p,
            (0xB0, [_, 0x06, v]) if self.parameter == FADER => {
                if let Some(c) = d.strip(self.channel) {
                    c.db = Some((to_db(*v) * 2.0).round() / 2.0);
                }
            }
            (0xB0, [_, 0x00, b]) => self.bank = *b,
            (0xC0, [_, s]) => d.recalled(u16::from(self.bank) * 128 + u16::from(*s) + 1),
            _ => {}
        }
    }
}

fn from_db(db: f32) -> u8 {
    if db <= -54.0 { 0 } else { ((db + 54.0) / 64.0 * 127.0).round().clamp(0.0, 127.0) as u8 }
}
fn socket(code: u8) -> Option<Socket> {
    SOCKETS.iter().find(|s| (s.0..s.0 + s.1).contains(&code)).map(|s| Socket { name: format!("{} {}", s.3, code - s.0 + s.2), ..Default::default() })
}

pub(crate) fn mute(n: u8, ch: u8, on: bool) -> [u8; 6] {
    [0x90 | n, ch, if on { 0x7F } else { 0x3F }, 0x90 | n, ch, 0]
}

/// The bytes for an act, and notes in `desk` what it asks for: the desk
/// doesn't echo what it is sent.
fn to_wire(act: &Act, n: u8, desk: &mut Desk) -> Result<Vec<u8>, String> {
    let code = |p: Part, i: u8| p.code(i).ok_or("The desk has no such channel.".to_string());
    Ok(match *act {
        Act::Mute { part, number, on } => {
            let c = code(part, number)?;
            desk.strips(part).entry(number).or_default().muted = Some(on);
            mute(n, c, on).to_vec()
        }
        Act::Fader { part, number, db } => {
            let c = code(part, number)?;
            let strip = desk.strips(part).entry(number).or_default();
            // Moving from an unknown place could be a jump of 50 dB.
            let was = strip.db.ok_or("Move that fader on the desk once first, so the app knows where it is.")?;
            if !db.is_finite() || db > was && (db > TOP || db > was + STEP) {
                return Err("That is too big a rise to do from here. Use the desk.".into());
            }
            strip.db = Some(db.max(-54.0));
            let b = 0xB0 | n;
            vec![b, 0x63, c, b, 0x62, FADER, b, 0x06, from_db(db)]
        }
        Act::Scene { number } if (1..=500).contains(&number) => {
            desk.recalled(number);
            let s = number - 1;
            vec![0xB0 | n, 0, (s / 128) as u8, 0xC0 | n, (s % 128) as u8]
        }
        Act::Scene { .. } => return Err("The desk has no such scene.".into()),
    })
}

async fn run(to: String, n: u8, mut line: Line<Desk, Act>) {
    loop {
        let why = session(&to, n, &mut line).await.err().unwrap_or_default();
        line.lost(why);
        line.refuse_all("The desk isn't answering.");
        sleep(Duration::from_secs(2)).await;
    }
}

async fn session(to: &str, n: u8, line: &mut Line<Desk, Act>) -> Answer {
    let quiet = || format!("The sound desk isn't answering at {to}.");
    let mut tcp = timeout(Duration::from_secs(3), TcpStream::connect(to)).await.map_err(|_| quiet())?.map_err(|_| quiet())?;
    let _ = tcp.set_nodelay(true);
    let (mut rx, mut tx) = tcp.split();
    let mut desk = Desk::default();
    let (mut midi, mut ear) = (Midi::default(), Ear::default());
    let mut buf = [0u8; 1024];
    // Input names first: they are what people look for.
    let ask = |what: u8, code: u8| { let mut m = HEAD.to_vec(); m.extend([n, what, code, 0xF7]); m };
    let strips = || Part::ALL.iter().flat_map(|p| p.1..p.1 + p.2);
    let preamps = || SOCKETS.iter().flat_map(|s| s.0..s.0 + s.1);
    let asks: Vec<Vec<u8>> = strips().map(|c| ask(0x01, c)).chain(strips().map(|c| ask(0x04, c))).chain(preamps().flat_map(|c| [ask(0x0A, c), ask(0x07, c)])).collect();
    let mut asking = 0usize;
    let mut heard = Instant::now();
    let mut asked = Instant::now();
    let mut tick = interval(Duration::from_millis(25));
    loop {
        tokio::select! {
            got = rx.read(&mut buf) => {
                let got = got.map_err(|_| quiet())?;
                if got == 0 { return Err(quiet()) }
                heard = Instant::now();
                for b in &buf[..got] {
                    if let Some(m) = midi.feed(*b) { ear.hear(&m, n, &mut desk) }
                }
                line.heard(&desk);
            }
            Some((act, answer)) = line.ask() => {
                let bytes = match to_wire(&act, n, &mut desk) {
                    Ok(b) => b,
                    Err(why) => { let _ = answer.send(Err(why)); continue }
                };
                tx.write_all(&bytes).await.map_err(|_| quiet())?;
                line.heard(&desk);
                let _ = answer.send(Ok(()));
            }
            _ = tick.tick() => {
                // Names first, a few at a time, then one now and again: an
                // answered name is also how we know the desk is there.
                // Then round again slowly, so a renamed channel or a socket's
                // 48 volts shows up without reconnecting.
                let all = asking < asks.len();
                if all || asked.elapsed() > Duration::from_millis(500) {
                    tx.write_all(&asks[asking % asks.len()]).await.map_err(|_| quiet())?;
                    asking = if all { asking + 1 } else { asks.len() + (asking + 1) % asks.len() };
                    asked = Instant::now();
                }
                if heard.elapsed() > Duration::from_secs(5) { return Err(quiet()) }
            }
        }
    }
}

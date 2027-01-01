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
const FIRST_INPUT: u8 = 0x20;
pub const INPUTS: u8 = 48;
const FADER: u8 = 0x17;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Channel {
    pub name: String,
    /// None until the desk has told us.
    pub muted: Option<bool>,
    /// Decibels, None until told. Below -54 the desk means off.
    pub db: Option<f32>,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Desk {
    /// Inputs, 1 to 48.
    pub inputs: BTreeMap<u8, Channel>,
    /// The last scene recalled since we connected.
    pub scene: Option<u16>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "gld", rename_all = "snake_case")]
pub enum Act {
    Mute { input: u8, on: bool },
    Scene { number: u16 },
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
        let input = |ch: u8| (FIRST_INPUT..FIRST_INPUT + INPUTS).contains(&ch).then(|| ch - FIRST_INPUT + 1);
        if m[0] == 0xF0 {
            if m.len() > 11 && m[..8] == HEAD && m[8] & 0x0F == n && m[9] == 0x02 {
                if let Some(i) = input(m[10]) {
                    d.inputs.entry(i).or_default().name = String::from_utf8_lossy(&m[11..m.len() - 1]).trim_matches(|c: char| c == '\0' || c.is_whitespace()).to_string();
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
                if let Some(i) = input(*ch) {
                    d.inputs.entry(i).or_default().muted = Some(*v >= 0x40);
                }
            }
            (0xB0, [_, 0x63, ch]) => self.channel = *ch,
            (0xB0, [_, 0x62, p]) => self.parameter = *p,
            (0xB0, [_, 0x06, v]) if self.parameter == FADER => {
                if let Some(i) = input(self.channel) {
                    d.inputs.entry(i).or_default().db = Some((to_db(*v) * 2.0).round() / 2.0);
                }
            }
            (0xB0, [_, 0x00, b]) => self.bank = *b,
            (0xC0, [_, s]) => d.scene = Some(u16::from(self.bank) * 128 + u16::from(*s) + 1),
            _ => {}
        }
    }
}

pub(crate) fn mute(n: u8, input: u8, on: bool) -> [u8; 6] {
    let ch = FIRST_INPUT + input - 1;
    [0x90 | n, ch, if on { 0x7F } else { 0x3F }, 0x90 | n, ch, 0]
}

async fn run(to: String, n: u8, mut line: Line<Desk, Act>) {
    loop {
        let why = session(&to, n, &mut line).await.err().unwrap_or_default();
        line.lost(why);
        while let Ok((_, answer)) = line.asks.try_recv() {
            let _ = answer.send(Err("The desk isn't answering.".into()));
        }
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
    let mut asking = 1u8;
    let mut heard = Instant::now();
    let mut asked = Instant::now();
    let mut tick = interval(Duration::from_millis(40));
    let name = |i: u8| { let mut m = HEAD.to_vec(); m.extend([n, 0x01, FIRST_INPUT + i - 1, 0xF7]); m };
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
            Some((act, answer)) = line.asks.recv() => {
                let bytes = match act {
                    Act::Mute { input, on } if (1..=INPUTS).contains(&input) => mute(n, input, on).to_vec(),
                    Act::Scene { number } if (1..=500).contains(&number) => { let s = number - 1; vec![0xB0 | n, 0, (s / 128) as u8, 0xC0 | n, (s % 128) as u8] }
                    _ => { let _ = answer.send(Err("The desk has no such channel or scene.".into())); continue }
                };
                tx.write_all(&bytes).await.map_err(|_| quiet())?;
                // The desk doesn't echo what it is sent, so note what we asked for.
                if let Act::Mute { input, on } = act { desk.inputs.entry(input).or_default().muted = Some(on) }
                line.heard(&desk);
                let _ = answer.send(Ok(()));
            }
            _ = tick.tick() => {
                // Names first, a few at a time, then one now and again: an
                // answered name is also how we know the desk is there.
                if asking <= INPUTS { tx.write_all(&name(asking)).await.map_err(|_| quiet())?; asking += 1; asked = Instant::now(); }
                else if asked.elapsed() > Duration::from_secs(1) { tx.write_all(&name(1)).await.map_err(|_| quiet())?; asked = Instant::now(); }
                if heard.elapsed() > Duration::from_secs(5) { return Err(quiet()) }
            }
        }
    }
}

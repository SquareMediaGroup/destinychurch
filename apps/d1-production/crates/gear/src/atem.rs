//! Blackmagic ATEM switchers over the network (UDP 9910). Two-way: it follows
//! whatever the panel does, and never assumes a command worked until the
//! switcher says so. Derived from Churchfront Video (see NOTICE).

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tokio::net::UdpSocket;
use tokio::time::{interval, sleep, timeout};

use crate::{address, open, Answer, Connection, Line};

pub const PORT: u16 = 9910;
pub(crate) const ACK_REQUEST: u8 = 0x01;
pub(crate) const NEW_SESSION: u8 = 0x02;
pub(crate) const RETRANSMIT: u8 = 0x04;
const RESEND_REQUEST: u8 = 0x08;
pub(crate) const ACK: u8 = 0x10;
const HELLO: [u8; 20] = [0x10, 0x14, 0x53, 0xAB, 0, 0, 0, 0, 0, 0x3A, 0, 0, 0x01, 0, 0, 0, 0, 0, 0, 0];

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Source {
    pub name: String,
    pub short: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Switcher {
    pub model: String,
    pub version: String,
    pub sources: BTreeMap<u16, Source>,
    /// What is on the stream.
    pub live: u16,
    pub next: u16,
    /// 0 to 1 while fading.
    pub fading: Option<f32>,
    pub fade_frames: u8,
    /// Downstream keys: things over the picture.
    pub over: BTreeMap<u8, bool>,
    pub keys: BTreeMap<u8, bool>,
    pub black: bool,
    pub aux: BTreeMap<u8, u16>,
    pub macros: BTreeMap<u16, String>,
    /// Sources on air now, as the switcher sees it (a key's camera counts).
    pub on_air: Vec<u16>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "atem", rename_all = "snake_case")]
pub enum Act {
    Next { source: u16 },
    Cut,
    Fade { frames: Option<u8> },
    /// Puts a source live: next, then a cut or a fade.
    Show { source: u16, fade_frames: Option<u8> },
    Over { key: u8, on: bool },
    Aux { aux: u8, source: u16 },
    Macro { index: u16 },
    FadeToBlack,
}

pub type Atem = Connection<Switcher, Act>;

pub fn connect(host: &str) -> Atem {
    let to = address(host, PORT);
    open(move |line| run(to, line))
}

pub(crate) fn u16_at(d: &[u8], i: usize) -> u16 {
    d.get(i..i + 2).map_or(0, |b| u16::from_be_bytes([b[0], b[1]]))
}
fn text(d: &[u8]) -> String {
    String::from_utf8_lossy(d.split(|b| *b == 0).next().unwrap_or_default()).trim().to_string()
}
pub(crate) fn command(name: &str, data: &[u8]) -> Vec<u8> {
    let mut c = ((8 + data.len()) as u16).to_be_bytes().to_vec();
    c.extend([0, 0]);
    c.extend(name.as_bytes());
    c.extend(data);
    c
}
/// Splits a packet's body into (name, data).
pub(crate) fn commands(body: &[u8]) -> Vec<(&str, &[u8])> {
    let mut out = vec![];
    let mut at = 0;
    while at + 8 <= body.len() {
        let len = u16_at(body, at) as usize;
        if len < 8 || at + len > body.len() {
            break;
        }
        if let Ok(name) = std::str::from_utf8(&body[at + 4..at + 8]) {
            out.push((name, &body[at + 8..at + len]));
        }
        at += len;
    }
    out
}

impl Switcher {
    fn take(&mut self, name: &str, d: &[u8]) {
        let main = d.first() == Some(&0);
        match name {
            "_ver" if d.len() >= 4 => self.version = format!("{}.{}", u16_at(d, 0), u16_at(d, 2)),
            "_pin" => self.model = text(&d[..d.len().min(44)]),
            "InPr" if d.len() >= 26 => {
                self.sources.insert(u16_at(d, 0), Source { name: text(&d[2..22]), short: text(&d[22..26]) });
            }
            // A finished fade shows as a new programme: the switcher doesn't
            // always send a last "not fading" after it.
            "PrgI" if d.len() >= 4 && main => {
                if self.live != u16_at(d, 2) {
                    self.fading = None;
                }
                self.live = u16_at(d, 2);
            }
            "PrvI" if d.len() >= 4 && main => self.next = u16_at(d, 2),
            "TrPs" if d.len() >= 6 && main => self.fading = (d[1] != 0).then(|| f32::from(u16_at(d, 4)) / 10_000.0),
            "TMxP" if d.len() >= 2 && main => self.fade_frames = d[1],
            "KeOn" if d.len() >= 3 && main => {
                self.keys.insert(d[1], d[2] != 0);
            }
            "DskS" if d.len() >= 2 => {
                self.over.insert(d[0], d[1] != 0);
            }
            "FtbS" if d.len() >= 2 && main => self.black = d[1] != 0,
            "AuxS" if d.len() >= 4 => {
                self.aux.insert(d[0], u16_at(d, 2));
            }
            "MPrp" if d.len() >= 8 => {
                let (i, len) = (u16_at(d, 0), u16_at(d, 4) as usize);
                if d[2] != 0 {
                    let n = text(d.get(8..8 + len).unwrap_or_default());
                    self.macros.insert(i, if n.is_empty() { format!("Macro {}", i + 1) } else { n });
                } else {
                    self.macros.remove(&i);
                }
            }
            "TlSr" if d.len() >= 2 => {
                self.on_air = d[2..].chunks_exact(3).take(u16_at(d, 0) as usize).filter(|c| c[2] & 1 != 0).map(|c| u16::from_be_bytes([c[0], c[1]])).collect();
            }
            _ => {}
        }
    }
}

fn to_wire(a: &Act, now: &Switcher) -> Result<Vec<Vec<u8>>, String> {
    let src = |s: u16| -> Result<[u8; 2], String> {
        if now.sources.contains_key(&s) { Ok(s.to_be_bytes()) } else { Err(format!("The switcher has no source {s}.")) }
    };
    let next = |s: u16| src(s).map(|b| command("CPvI", &[0, 0, b[0], b[1]]));
    let cut = || command("DCut", &[0; 4]);
    let auto = || command("DAut", &[0; 4]);
    let rate = |f: u8| command("CTMx", &[0, f.clamp(1, 250), 0, 0]);
    Ok(match a {
        Act::Next { source } => vec![next(*source)?],
        Act::Cut => vec![cut()],
        Act::Fade { frames } => frames.map(rate).into_iter().chain([auto()]).collect(),
        // Already live: cutting would take it away again.
        Act::Show { source, .. } if *source == now.live && now.fading.is_none() => vec![],
        Act::Show { source, fade_frames: None } => vec![next(*source)?, cut()],
        Act::Show { source, fade_frames: Some(f) } => vec![next(*source)?, rate(*f), auto()],
        Act::Over { key, on } => {
            if !now.over.contains_key(key) {
                return Err(format!("The switcher has no layer {}.", key + 1));
            }
            vec![command("CDsL", &[*key, u8::from(*on), 0, 0])]
        }
        Act::Aux { aux, source } => {
            let b = src(*source)?;
            vec![command("CAuS", &[1, *aux, b[0], b[1]])]
        }
        Act::Macro { index } => {
            if !now.macros.contains_key(index) {
                return Err(format!("The switcher has no macro {}.", index + 1));
            }
            let b = index.to_be_bytes();
            vec![command("MAct", &[b[0], b[1], 0, 0])]
        }
        Act::FadeToBlack => vec![command("FtbA", &[0; 4])],
    })
}

/// Our packets that the switcher hasn't confirmed yet.
struct Sent {
    id: u16,
    bytes: Vec<u8>,
    at: Instant,
    tries: u8,
}

async fn run(to: String, mut line: Line<Switcher, Act>) {
    loop {
        let why = session(&to, &mut line).await.err().unwrap_or_default();
        line.lost(why);
        // Anything asked for while it was away is refused, never saved up.
        while let Ok((_, answer)) = line.asks.try_recv() {
            let _ = answer.send(Err("The ATEM isn't answering.".into()));
        }
        sleep(Duration::from_millis(1000)).await;
    }
}

async fn session(to: &str, line: &mut Line<Switcher, Act>) -> Answer {
    let quiet = || format!("No answer from the ATEM at {to}.");
    let socket = UdpSocket::bind("0.0.0.0:0").await.map_err(|e| e.to_string())?;
    socket.connect(to).await.map_err(|_| quiet())?;
    socket.send(&HELLO).await.map_err(|_| quiet())?;
    let mut s = Switcher::default();
    let mut ready = false;
    let (mut session, mut last_remote, mut local) = ([0x53u8, 0xAB], None::<u16>, 0u16);
    let mut sent: Vec<Sent> = vec![];
    let mut heard = Instant::now();
    let mut tick = interval(Duration::from_millis(20));
    let mut buf = [0u8; 2048];
    loop {
        tokio::select! {
            got = socket.recv(&mut buf) => {
                let n = got.map_err(|_| quiet())?;
                if n < 12 { continue }
                let b = &buf[..n];
                heard = Instant::now();
                let (flags, len) = (b[0] >> 3, (usize::from(b[0] & 7) << 8 | usize::from(b[1])).min(n));
                let id = u16_at(b, 10);
                session = [b[2], b[3]];
                let ack = |id: u16| { let i = id.to_be_bytes(); [ACK << 3, 12, session[0], session[1], i[0], i[1], 0, 0, 0, 0, 0, 0] };
                if flags & NEW_SESSION != 0 {
                    last_remote = None;
                    let _ = socket.send(&ack(id)).await;
                    continue;
                }
                if flags & ACK_REQUEST != 0 {
                    let _ = socket.send(&ack(id)).await;
                    // The switcher repeats itself when it isn't sure we heard.
                    // Applying a repeat could undo something newer.
                    let fresh = last_remote.map_or(1, |l| (i32::from(id) - i32::from(l) + 32768) % 32768);
                    if fresh > 0 && fresh < 16384 {
                        last_remote = Some(id);
                        for (name, d) in commands(&b[12..len.max(12)]) {
                            if name == "InCm" { ready = true }
                            s.take(name, d);
                        }
                    }
                }
                if flags & ACK != 0 {
                    let to = i32::from(u16_at(b, 4));
                    sent.retain(|p| (to - i32::from(p.id) + 32768) % 32768 >= 16384);
                }
                if flags & RESEND_REQUEST != 0 {
                    for p in &sent { let _ = socket.send(&p.bytes).await; }
                }
                if ready { line.heard(&s) }
            }
            Some((act, answer)) = line.asks.recv() => {
                if !ready {
                    let _ = answer.send(Err("The ATEM isn't ready yet.".into()));
                    continue;
                }
                match to_wire(&act, &s) {
                    Err(why) => { let _ = answer.send(Err(why)); }
                    Ok(list) => {
                        for c in list {
                            local = (local + 1) % 32768;
                            let (n, i) = (12 + c.len(), local.to_be_bytes());
                            let mut p = vec![ACK_REQUEST << 3 | (n >> 8) as u8 & 7, n as u8, session[0], session[1], 0, 0, 0, 0, 0, 0, i[0], i[1]];
                            p.extend(c);
                            let _ = socket.send(&p).await;
                            sent.push(Sent { id: local, bytes: p, at: Instant::now(), tries: 0 });
                        }
                        let _ = answer.send(Ok(()));
                    }
                }
            }
            _ = tick.tick() => {
                if heard.elapsed() > Duration::from_secs(3) { return Err(quiet()) }
                for p in &mut sent {
                    if p.at.elapsed() < Duration::from_millis(60) { continue }
                    if p.tries >= 10 { return Err("The ATEM stopped taking commands.".into()) }
                    p.bytes[0] |= RETRANSMIT << 3;
                    let _ = socket.send(&p.bytes).await;
                    p.at = Instant::now();
                    p.tries += 1;
                }
            }
        }
    }
}

/// Finds ATEMs by saying hello to an address and seeing if one answers.
pub async fn is_there(host: &str) -> bool {
    let Ok(s) = UdpSocket::bind("0.0.0.0:0").await else { return false };
    if s.connect(address(host, PORT)).await.is_err() || s.send(&HELLO).await.is_err() {
        return false;
    }
    let mut b = [0u8; 64];
    matches!(timeout(Duration::from_millis(600), s.recv(&mut b)).await, Ok(Ok(n)) if n >= 12)
}

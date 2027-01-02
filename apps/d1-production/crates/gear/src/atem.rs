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
    #[serde(with = "crate::by_number")]
    pub sources: BTreeMap<u16, Source>,
    /// What is on the stream.
    pub live: u16,
    pub next: u16,
    /// 0 to 1 while fading.
    pub fading: Option<f32>,
    pub fade_frames: u8,
    /// Downstream keys: things over the picture.
    #[serde(with = "crate::by_number")]
    pub over: BTreeMap<u8, bool>,
    /// Keys on the main mix, such as picture in picture.
    #[serde(with = "crate::by_number")]
    pub keys: BTreeMap<u8, bool>,
    pub black: bool,
    #[serde(with = "crate::by_number")]
    pub aux: BTreeMap<u8, u16>,
    #[serde(with = "crate::by_number")]
    pub macros: BTreeMap<u16, String>,
    /// The macro running now.
    pub running: Option<u16>,
    /// Pictures kept in the switcher, and which one each player shows.
    #[serde(with = "crate::by_number")]
    pub stills: BTreeMap<u16, String>,
    #[serde(with = "crate::by_number")]
    pub players: BTreeMap<u8, u16>,
    /// 0 mix, 1 dip, 2 wipe, 3 DVE, 4 sting.
    pub style: u8,
    /// What the next transition takes with it: 1 is the picture, the rest keys.
    pub takes: u8,
    /// Only on models that stream or record by themselves.
    pub streaming: Option<bool>,
    pub recording: Option<bool>,
    /// Seconds of room left to record.
    pub room: Option<u32>,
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
    /// The same, faded.
    FadeOver { key: u8, on: bool },
    Key { key: u8, on: bool },
    Still { player: u8, still: u16 },
    Style { style: u8 },
    StopMacro,
    Record { on: bool },
    Stream { on: bool },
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
    fn minor(&self) -> u16 {
        self.version.split('.').nth(1).and_then(|m| m.parse().ok()).unwrap_or(0)
    }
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
            "MRPr" if d.len() >= 4 => self.running = (d[0] & 1 != 0).then(|| u16_at(d, 2)),
            "MPfe" if d.len() >= 24 && d[0] == 0 => {
                let (i, len) = (u16_at(d, 2), d[23] as usize);
                if d[4] == 1 {
                    let n = text(d.get(24..24 + len).unwrap_or_default());
                    self.stills.insert(i, if n.is_empty() { format!("Still {}", i + 1) } else { n });
                } else {
                    self.stills.remove(&i);
                }
            }
            "MPCE" if d.len() >= 4 && d[1] == 1 => {
                self.players.insert(d[0], u16::from(d[2]));
            }
            "TrSS" if d.len() >= 5 && main => (self.style, self.takes) = (d[3], d[4]),
            "StRS" if d.len() >= 2 => self.streaming = Some(u16_at(d, 0) & 0x04 != 0),
            "RTMS" if d.len() >= 2 => {
                self.recording = Some(u16_at(d, 0) & 1 != 0);
                self.room = d.get(4..8).map(|b| u32::from_be_bytes([b[0], b[1], b[2], b[3]]));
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
    // The panel may have been left on a wipe, or set to take a key with the next
    // cut. Ours are always a plain cut or mix of the picture alone.
    let plain = || if now.takes == 0 || (now.style, now.takes) == (0, 1) { vec![] } else { vec![command("CTTp", &[3, 0, 0, 1])] };
    let rate = |f: u8| command("CTMx", &[0, f.clamp(1, 250), 0, 0]);
    Ok(match a {
        Act::Next { source } => vec![next(*source)?],
        Act::Cut => vec![cut()],
        Act::Fade { frames } => frames.map(rate).into_iter().chain([auto()]).collect(),
        // Already live: cutting would take it away again.
        Act::Show { source, .. } if *source == now.live && now.fading.is_none() => vec![],
        Act::Show { source, fade_frames: None } => plain().into_iter().chain([next(*source)?, cut()]).collect(),
        Act::Show { source, fade_frames: Some(f) } => plain().into_iter().chain([next(*source)?, rate(*f), auto()]).collect(),
        Act::Over { key, on } => {
            if !now.over.contains_key(key) {
                return Err(format!("The switcher has no layer {}.", key + 1));
            }
            vec![command("CDsL", &[*key, u8::from(*on), 0, 0])]
        }
        Act::FadeOver { key, on } => match now.over.get(key) {
            None => return Err(format!("The switcher has no layer {}.", key + 1)),
            // Fading a layer that is already there would take it off.
            Some(is) if is == on => vec![],
            // The order of the bytes changed at protocol 2.29.
            Some(_) if now.minor() >= 29 => vec![command("DDsA", &[1, *key, u8::from(*on), 0])],
            Some(_) => vec![command("DDsA", &[*key, 0, 0, 0])],
        },
        Act::Key { key, on } => {
            if !now.keys.contains_key(key) {
                return Err(format!("The switcher has no key {}.", key + 1));
            }
            vec![command("CKOn", &[0, *key, u8::from(*on), 0])]
        }
        Act::Still { player, still } => {
            if !now.stills.contains_key(still) || !now.players.contains_key(player) {
                return Err("The switcher has no such picture.".into());
            }
            vec![command("MPSS", &[3, *player, 1, *still as u8, 0, 0, 0, 0])]
        }
        Act::Style { style } if *style < 5 => vec![command("CTTp", &[1, 0, *style, 0])],
        Act::Style { .. } => return Err("The switcher has no such transition.".into()),
        Act::StopMacro => vec![command("MAct", &[0xFF, 0xFF, 1, 0])],
        Act::Record { on } => {
            if now.recording.is_none() { return Err("This switcher doesn't record.".into()) }
            vec![command("RcTM", &[u8::from(*on), 0, 0, 0])]
        }
        Act::Stream { on } => {
            if now.streaming.is_none() { return Err("This switcher doesn't stream by itself.".into()) }
            vec![command("StrR", &[u8::from(*on), 0, 0, 0])]
        }
        Act::Aux { aux, source } => {
            if !now.aux.contains_key(aux) {
                return Err(format!("The switcher has no output {}.", aux + 1));
            }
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
    /// Told once the switcher has confirmed it.
    answer: Option<tokio::sync::oneshot::Sender<Answer>>,
}

async fn run(to: String, mut line: Line<Switcher, Act>) {
    loop {
        let why = session(&to, &mut line).await.err().unwrap_or_default();
        line.lost(why);
        // Anything asked for while it was away is refused, never saved up.
        line.refuse_all("The ATEM isn't answering.");
        sleep(Duration::from_millis(1000)).await;
    }
}

async fn post(socket: &UdpSocket, sent: &mut Vec<Sent>, local: &mut u16, session: [u8; 2], c: Vec<u8>, answer: Option<tokio::sync::oneshot::Sender<Answer>>) {
    *local = (*local + 1) % 32768;
    let (n, i) = (12 + c.len(), local.to_be_bytes());
    let mut p = vec![ACK_REQUEST << 3 | (n >> 8) as u8 & 7, n as u8, session[0], session[1], 0, 0, 0, 0, 0, 0, i[0], i[1]];
    p.extend(c);
    let _ = socket.send(&p).await;
    sent.push(Sent { id: *local, bytes: p, at: Instant::now(), tries: 0, answer });
}

async fn session(to: &str, line: &mut Line<Switcher, Act>) -> Answer {
    let quiet = || format!("No answer from the ATEM at {to}.");
    let socket = UdpSocket::bind("0.0.0.0:0").await.map_err(|e| e.to_string())?;
    socket.connect(to).await.map_err(|_| quiet())?;
    socket.send(&HELLO).await.map_err(|_| quiet())?;
    let mut s = Switcher::default();
    let mut ready = false;
    let began = Instant::now();
    // Where the last cut or fade we sent is going, until it gets there.
    let mut going: Option<(u16, Instant)> = None;
    // Asked for while that was happening: it goes next.
    let mut after: Option<u16> = None;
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
                    sent.retain_mut(|p| {
                        let waiting = (to - i32::from(p.id) + 32768) % 32768 >= 16384;
                        if !waiting {
                            if let Some(a) = p.answer.take() { let _ = a.send(Ok(())); }
                        }
                        waiting
                    });
                }
                if flags & RESEND_REQUEST != 0 {
                    for p in &sent { let _ = socket.send(&p.bytes).await; }
                }
                if going.is_some_and(|(to, at)| s.fading.is_none() && (s.live == to || at.elapsed() > Duration::from_millis(600))) { going = None }
                if going.is_none() && s.fading.is_none() {
                    if let Some(source) = after.take() {
                        let list = to_wire(&Act::Show { source, fade_frames: None }, &s).unwrap_or_default();
                        if !list.is_empty() { going = Some((source, Instant::now())) }
                        for c in list { post(&socket, &mut sent, &mut local, session, c, None).await }
                    }
                }
                if ready { line.heard(&s) }
            }
            Some((act, answer)) = line.ask() => {
                if !ready {
                    let _ = answer.send(Err("The ATEM isn't ready yet.".into()));
                    continue;
                }
                // Undo straight after a Go: the switcher is still on its way,
                // so let it arrive and then go back.
                if let Act::Show { source, .. } = act {
                    if going.is_some() || s.fading.is_some() {
                        let on_its_way = going.is_some_and(|(to, _)| to == source) && after.is_none();
                        after = (!on_its_way && s.sources.contains_key(&source)).then_some(source);
                        let _ = answer.send(Ok(()));
                        continue;
                    }
                }
                match to_wire(&act, &s) {
                    Err(why) => { let _ = answer.send(Err(why)); }
                    // Already so.
                    Ok(list) if list.is_empty() => { let _ = answer.send(Ok(())); }
                    Ok(list) => {
                        match act {
                            Act::Show { source, .. } => going = Some((source, Instant::now())),
                            Act::Cut | Act::Fade { .. } => going = Some((s.next, Instant::now())),
                            _ => {}
                        }
                        let (last, mut answer) = (list.len() - 1, Some(answer));
                        for (n, c) in list.into_iter().enumerate() {
                            let a = if n == last { answer.take() } else { None };
                            post(&socket, &mut sent, &mut local, session, c, a).await;
                        }
                    }
                }
            }
            _ = tick.tick() => {
                if heard.elapsed() > Duration::from_secs(3) { return Err(quiet()) }
                // It is there, but part of its introduction was lost. It won't say
                // it again in this session, so start another.
                if !ready && began.elapsed() > Duration::from_secs(4) { return Err(quiet()) }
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

//! A pretend ATEM Television Studio: 8 inputs, 2 layers over the picture.

use std::collections::BTreeMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use tokio::net::UdpSocket;
use tokio::task::JoinHandle;
use tokio::time::sleep;

use crate::atem::{command, commands, u16_at, ACK, ACK_REQUEST, NEW_SESSION, RETRANSMIT};

pub struct State {
    pub live: u16,
    pub next: u16,
    pub frames: u8,
    pub fading: bool,
    pub over: BTreeMap<u8, bool>,
    /// Every command received, for the tests to look at.
    pub got: Vec<String>,
    /// Unplugged: hears nothing and says nothing.
    pub deaf: bool,
    id: u16,
    client: Option<SocketAddr>,
}

#[derive(Clone)]
pub struct FakeAtem {
    pub state: Arc<Mutex<State>>,
    pub address: SocketAddr,
    socket: Arc<UdpSocket>,
    _task: Arc<Stop>,
}
struct Stop(JoinHandle<()>);
impl Drop for Stop {
    fn drop(&mut self) {
        self.0.abort();
    }
}

const SOURCES: [(u16, &str, &str); 9] = [(0, "Black", "BLK"), (1, "PTZ left", "CAM1"), (2, "PTZ back", "CAM2"), (3, "PTZ right", "CAM3"), (4, "Slides", "PRO"), (5, "Holding", "HOLD"), (1000, "Color Bars", "BARS"), (3010, "Media Player 1", "MP1"), (10010, "Program", "PGM")];

impl FakeAtem {
    pub async fn start(port: u16) -> std::io::Result<FakeAtem> {
        let socket = Arc::new(UdpSocket::bind(("0.0.0.0", port)).await?);
        let address = SocketAddr::from(([127, 0, 0, 1], socket.local_addr()?.port()));
        let state = Arc::new(Mutex::new(State { live: 1, next: 2, frames: 25, fading: false, over: BTreeMap::from([(0, false), (1, false)]), got: vec![], deaf: false, id: 0, client: None }));
        let me = Serve { socket: socket.clone(), state: state.clone() };
        let task = tokio::spawn(async move { me.run().await });
        Ok(FakeAtem { state, address, socket, _task: Arc::new(Stop(task)) })
    }
    /// Somebody uses the panel.
    pub async fn press_panel(&self, live: u16) {
        self.state.lock().unwrap().live = live;
        Serve { socket: self.socket.clone(), state: self.state.clone() }.say_bus().await;
    }
}

#[derive(Clone)]
struct Serve {
    socket: Arc<UdpSocket>,
    state: Arc<Mutex<State>>,
}

impl Serve {
    async fn send(&self, flags: u8, body: &[u8], ack: u16) {
        let (client, id) = {
            let mut s = self.state.lock().unwrap();
            if flags & ACK_REQUEST != 0 {
                s.id = (s.id + 1) % 32768;
            }
            (s.client.filter(|_| !s.deaf), if flags & ACK_REQUEST != 0 { s.id } else { 0 })
        };
        let (n, a, i) = (12 + body.len(), ack.to_be_bytes(), id.to_be_bytes());
        let mut p = vec![flags << 3 | (n >> 8) as u8 & 7, n as u8, 0x80, 0x01, a[0], a[1], 0, 0, 0, 0, i[0], i[1]];
        p.extend(body);
        if let Some(c) = client {
            let _ = self.socket.send_to(&p, c).await;
        }
    }
    fn bus(&self) -> Vec<u8> {
        let s = self.state.lock().unwrap();
        let (l, n) = (s.live.to_be_bytes(), s.next.to_be_bytes());
        let mut out = command("PrgI", &[0, 0, l[0], l[1]]);
        out.extend(command("PrvI", &[0, 0, n[0], n[1], 0, 0, 0, 0]));
        let mut tally = (SOURCES.len() as u16).to_be_bytes().to_vec();
        for (id, _, _) in SOURCES {
            tally.extend(id.to_be_bytes());
            tally.push(u8::from(id == s.live) | u8::from(id == s.next) << 1);
        }
        out.extend(command("TlSr", &tally));
        out
    }
    async fn say_bus(&self) {
        let b = self.bus();
        self.send(ACK_REQUEST, &b, 0).await;
    }
    fn layers(&self) -> Vec<u8> {
        self.state.lock().unwrap().over.iter().flat_map(|(k, on)| command("DskS", &[*k, u8::from(*on), 0, 0, 0, 0, 0, 0])).collect()
    }
    async fn introduce(&self) {
        let mut pin = b"ATEM Television Studio 4K8 (pretend)".to_vec();
        pin.resize(44, 0);
        let mut first = command("_ver", &[0, 2, 0, 30]);
        first.extend(command("_pin", &pin));
        self.send(ACK_REQUEST, &first, 0).await;
        let mut inputs = vec![];
        for (id, long, short) in SOURCES {
            let mut d = id.to_be_bytes().to_vec();
            let (mut l, mut s) = (long.as_bytes().to_vec(), short.as_bytes().to_vec());
            l.resize(20, 0);
            s.resize(4, 0);
            d.extend(l);
            d.extend(s);
            d.extend([0; 10]);
            inputs.extend(command("InPr", &d));
        }
        self.send(ACK_REQUEST, &inputs, 0).await;
        let mut rest = self.bus();
        rest.extend(self.layers());
        rest.extend(command("TMxP", &[0, 25, 0, 0]));
        rest.extend(command("FtbS", &[0, 0, 0, 0]));
        rest.extend(command("AuxS", &[0, 0, 0, 4]));
        rest.extend(command("MPrp", &[&[0, 0, 1, 0, 0, 7, 0, 0], b"Walk-in".as_slice(), &[0]].concat()));
        rest.extend(command("InCm", &[0; 4]));
        self.send(ACK_REQUEST, &rest, 0).await;
    }
    async fn run(self) {
        let mut buf = [0u8; 2048];
        let mut seen = None;
        loop {
            let got = tokio::time::timeout(Duration::from_millis(500), self.socket.recv_from(&mut buf)).await;
            let Ok(got) = got else {
                self.send(ACK_REQUEST, &[], 0).await; // keep-alive
                continue;
            };
            let Ok((n, from)) = got else { continue };
            if n < 12 || self.state.lock().unwrap().deaf {
                continue;
            }
            let b = buf[..n].to_vec();
            let flags = b[0] >> 3;
            if flags & NEW_SESSION != 0 {
                {
                    let mut s = self.state.lock().unwrap();
                    s.client = Some(from);
                    s.id = 0;
                }
                seen = None;
                self.send(NEW_SESSION, &[2, 0, 0, 1, 0, 0, 0, 0], 0).await;
                self.introduce().await;
                continue;
            }
            if flags & ACK_REQUEST != 0 {
                let id = u16_at(&b, 10);
                self.send(ACK, &[], id).await;
                if seen == Some(id) || (flags & RETRANSMIT != 0 && seen.is_some_and(|s| id <= s)) {
                    continue;
                }
                seen = Some(id);
                for (name, d) in commands(&b[12..]) {
                    self.obey(name, d).await;
                }
            }
        }
    }
    async fn obey(&self, name: &str, d: &[u8]) {
        let frames = {
            let mut s = self.state.lock().unwrap();
            s.got.push(name.to_string());
            match name {
                "CPvI" => s.next = u16_at(d, 2),
                "CPgI" => s.live = u16_at(d, 2),
                "DCut" => {
                    let s = &mut *s;
                    std::mem::swap(&mut s.live, &mut s.next);
                }
                "CTMx" => s.frames = d[1],
                "CDsL" => {
                    s.over.insert(d[0], d[1] != 0);
                }
                _ => {}
            }
            s.frames
        };
        match name {
            "CPvI" | "CPgI" | "DCut" => self.say_bus().await,
            "CDsL" => {
                let l = self.layers();
                self.send(ACK_REQUEST, &l, 0).await;
            }
            "DAut" => {
                let me = self.clone();
                tokio::spawn(async move {
                    for step in 1..=5u16 {
                        let p = (step * 2000).to_be_bytes();
                        me.send(ACK_REQUEST, &command("TrPs", &[0, 1, 0, 0, p[0], p[1], 0, 0]), 0).await;
                        sleep(Duration::from_millis(u64::from(frames) * 8)).await;
                    }
                    {
                        let mut s = me.state.lock().unwrap();
                        let s = &mut *s;
                        std::mem::swap(&mut s.live, &mut s.next);
                    }
                    me.say_bus().await;
                });
            }
            _ => {}
        }
    }
}

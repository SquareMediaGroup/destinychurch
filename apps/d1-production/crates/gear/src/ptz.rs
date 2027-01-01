//! Datavideo PTZ cameras: VISCA messages inside DVIP, over TCP 5002. Only for
//! cameras that are on the network; ones on a serial cable can't be reached.

use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::{interval, sleep, timeout};

use crate::{address, open, Answer, Connection, Line};

pub const PORT: u16 = 5002;
/// The camera stops by itself if the app goes quiet while a button is held.
const LET_GO: Duration = Duration::from_millis(700);

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Camera {
    pub moving: bool,
    /// The last shot we sent it to.
    pub shot: Option<u8>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "ptz", rename_all = "snake_case")]
pub enum Act {
    /// -1 to 1 for each. Repeat while held; all zeros stops.
    Move { pan: f32, tilt: f32, zoom: f32 },
    Shot { number: u8 },
    SaveShot { number: u8 },
    Focus { near: bool },
    FocusStop,
    AutoFocus { on: bool },
    Home,
    /// The light on the camera: on the stream, or next.
    Tally { live: bool, next: bool },
}

pub type Ptz = Connection<Camera, Act>;

pub fn connect(host: &str) -> Ptz {
    let to = address(host, PORT);
    open(move |line| run(to, line))
}

pub(crate) fn packet(body: &[u8]) -> Vec<u8> {
    let n = body.len() + 5; // length (2), address, 01, FF
    let mut p = (n as u16).to_be_bytes().to_vec();
    p.extend([0x81, 0x01]);
    p.extend(body);
    p.push(0xFF);
    p
}

fn messages(a: &Act) -> Vec<Vec<u8>> {
    let way = |v: f32, minus: u8, plus: u8| if v < -0.02 { minus } else if v > 0.02 { plus } else { 3 };
    let speed = |v: f32, most: f32| (v.abs().min(1.0) * (most - 1.0)).round() as u8 + 1;
    match a {
        Act::Move { pan, tilt, zoom } => {
            let z = if *zoom > 0.02 { 0x20 + (zoom.min(1.0) * 7.0) as u8 } else if *zoom < -0.02 { 0x30 + (-zoom.max(-1.0) * 7.0) as u8 } else { 0 };
            vec![vec![0x06, 0x01, speed(*pan, 24.0), speed(*tilt, 20.0), way(*pan, 1, 2), way(*tilt, 2, 1)], vec![0x04, 0x07, z]]
        }
        Act::Shot { number } => vec![vec![0x04, 0x3F, 0x02, *number]],
        Act::SaveShot { number } => vec![vec![0x04, 0x3F, 0x01, *number]],
        Act::Focus { near } => vec![vec![0x04, 0x08, if *near { 3 } else { 2 }]],
        Act::FocusStop => vec![vec![0x04, 0x08, 0]],
        Act::AutoFocus { on } => vec![vec![0x04, 0x38, if *on { 2 } else { 3 }]],
        Act::Home => vec![vec![0x06, 0x04]],
        Act::Tally { live, next } => vec![vec![0x7E, 0x01, 0x0A, 0x00, if *live { 2 } else { 3 }, if *next && !*live { 2 } else { 3 }]],
    }
}

async fn run(to: String, mut line: Line<Camera, Act>) {
    loop {
        let why = session(&to, &mut line).await.err().unwrap_or_default();
        line.lost(why);
        line.refuse_all("The camera isn't answering.");
        sleep(Duration::from_secs(2)).await;
    }
}

/// However this connection ends, a moving camera is told to stop.
struct LastWord {
    line: std::net::TcpStream,
    moving: bool,
}
impl Drop for LastWord {
    fn drop(&mut self) {
        if self.moving {
            for m in messages(&Act::Move { pan: 0.0, tilt: 0.0, zoom: 0.0 }) {
                let _ = std::io::Write::write_all(&mut self.line, &packet(&m));
            }
        }
    }
}

async fn session(to: &str, line: &mut Line<Camera, Act>) -> Answer {
    let quiet = || format!("The camera at {to} isn't answering.");
    let tcp = timeout(Duration::from_secs(3), TcpStream::connect(to)).await.map_err(|_| quiet())?.map_err(|_| quiet())?;
    let _ = tcp.set_nodelay(true);
    // A second handle on the same line, to say stop from a place that can't wait.
    let tcp = tcp.into_std().map_err(|_| quiet())?;
    let spare = tcp.try_clone().map_err(|_| quiet())?;
    let (mut rx, mut tx) = TcpStream::from_std(tcp).map_err(|_| quiet())?.into_split();
    // Made last so it goes first: letting go of `tx` closes the line.
    let mut last = LastWord { line: spare, moving: false };
    let mut cam = Camera::default();
    let mut held: Option<Instant> = None;
    let mut heard = Instant::now();
    let mut asked = Instant::now() - Duration::from_secs(2);
    let mut buf = [0u8; 512];
    let mut tick = interval(Duration::from_millis(100));
    let stop = Act::Move { pan: 0.0, tilt: 0.0, zoom: 0.0 };
    loop {
        tokio::select! {
            got = rx.read(&mut buf) => {
                if got.map_err(|_| quiet())? == 0 { return Err(quiet()) }
                heard = Instant::now();
                line.heard(&cam);
            }
            Some((act, answer)) = line.ask() => {
                let ok = !matches!(&act, Act::Shot { number } | Act::SaveShot { number } if *number > 63);
                if !ok { let _ = answer.send(Err("Shots are numbered 0 to 63.".into())); continue }
                for m in messages(&act) { tx.write_all(&packet(&m)).await.map_err(|_| quiet())?; }
                match &act {
                    Act::Move { .. } if act == stop => { held = None; cam.moving = false; last.moving = false }
                    Act::Move { .. } => { held = Some(Instant::now()); cam.moving = true; last.moving = true; cam.shot = None }
                    Act::Shot { number } | Act::SaveShot { number } => cam.shot = Some(*number),
                    Act::Home => cam.shot = None,
                    _ => {}
                }
                line.heard(&cam);
                let _ = answer.send(Ok(()));
            }
            _ = tick.tick() => {
                // A camera is never left moving.
                if held.is_some_and(|h| h.elapsed() > LET_GO) {
                    for m in messages(&stop) { tx.write_all(&packet(&m)).await.map_err(|_| quiet())?; }
                    held = None;
                    last.moving = false;
                    cam.moving = false;
                    line.heard(&cam);
                }
                if asked.elapsed() > Duration::from_secs(1) {
                    // "How are you?": length, then 81 09 7E 7E 70 FF.
                    tx.write_all(&[0, 8, 0x81, 0x09, 0x7E, 0x7E, 0x70, 0xFF]).await.map_err(|_| quiet())?;
                    asked = Instant::now();
                }
                if heard.elapsed() > Duration::from_secs(5) { return Err(quiet()) }
            }
        }
    }
}

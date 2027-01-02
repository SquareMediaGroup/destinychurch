//! Talks to the booth's gear. Each system has one connection that reads all
//! the time and acts only when asked. Nothing here decides anything: who may
//! press what, and whether a system may be controlled at all, is the engine's job.
//!
//! - `atem`   the switcher, UDP 9910. Worked out from Churchfront Video's
//!            `ATEM.swift` (Apache 2.0, Copyright 2026 Churchfront LLC; see NOTICE)
//! - `slides` ProPresenter's own network API, HTTP
//! - `obs`    obs-websocket 5
//! - `titan`  Avolites Titan's web API, HTTP 4430
//! - `gld`    Allen & Heath GLD, MIDI over TCP 51325 (protocol V1.4)
//! - `ptz`    Datavideo cameras, VISCA inside DVIP, TCP 5002
//! - `level`  how loud the room is, from a microphone on this computer
//! - `follow` where in a song the singer is; `hear` listens, with a speech model
//! - `ndi`    small moving pictures from cameras
//! - `tracks` Playback's MIDI cues, as a song's tracks play
//! - `fake`   a pretend version of each, for tests and for trying the app at home

pub mod atem;
pub mod fake;
pub mod follow;
pub mod gld;
#[cfg(feature = "hear")]
pub mod hear;
pub mod level;
pub mod ndi;
pub mod obs;
pub mod ptz;
#[cfg(any(feature = "hear", test))]
mod resample;
pub mod slides;
pub mod titan;
#[cfg(any(target_os = "macos", windows))]
pub mod tracks;

use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tokio::sync::{mpsc, oneshot, watch};
use tokio::task::JoinHandle;

pub fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

/// What a system last told us, and whether it is still talking.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Reading<T> {
    pub up: bool,
    pub problem: Option<String>,
    /// When it last answered.
    pub heard_ms: i64,
    pub data: T,
}

/// Maps with number keys, kept readable inside tagged messages: serde can't
/// turn "3" back into 3 there by itself.
pub mod by_number {
    use std::collections::BTreeMap;
    use std::fmt::Display;
    use std::str::FromStr;

    use serde::{de::Error, Deserialize, Deserializer, Serialize, Serializer};

    pub fn serialize<K: Display, V: Serialize, S: Serializer>(m: &BTreeMap<K, V>, s: S) -> Result<S::Ok, S::Error> {
        s.collect_map(m.iter().map(|(k, v)| (k.to_string(), v)))
    }
    pub fn deserialize<'de, K: FromStr + Ord, V: Deserialize<'de>, D: Deserializer<'de>>(d: D) -> Result<BTreeMap<K, V>, D::Error> {
        BTreeMap::<String, V>::deserialize(d)?.into_iter().map(|(k, v)| Ok((k.parse().map_err(|_| D::Error::custom("not a number"))?, v))).collect()
    }
}

/// Something with a name that can be picked, as its own system lists it.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Pick {
    pub id: String,
    pub name: String,
    pub on: bool,
    pub colour: String,
}

pub type Answer = Result<(), String>;
pub(crate) type Ask<A> = (A, oneshot::Sender<Answer>);

/// A running connection. Dropping it hangs up.
pub struct Connection<T, A> {
    pub reading: watch::Receiver<Reading<T>>,
    asks: mpsc::UnboundedSender<Ask<A>>,
    task: JoinHandle<()>,
}

impl<T, A> Drop for Connection<T, A> {
    fn drop(&mut self) {
        self.task.abort();
    }
}

impl<T: Clone, A: Send + 'static> Connection<T, A> {
    pub fn now(&self) -> Reading<T> {
        self.reading.borrow().clone()
    }
    /// Sends one thing and says whether the system took it. It is in line
    /// before this returns, so presses arrive in the order they were made.
    pub fn act(&self, what: A) -> impl std::future::Future<Output = Answer> + Send + 'static {
        let (tx, rx) = oneshot::channel();
        let sent = self.asks.send((what, tx));
        async move {
            let gone = || "It isn't answering.".to_string();
            sent.map_err(|_| gone())?;
            match tokio::time::timeout(std::time::Duration::from_secs(4), rx).await {
                Ok(Ok(answer)) => answer,
                _ => Err(gone()),
            }
        }
    }
}

pub(crate) struct Line<T, A> {
    pub out: watch::Sender<Reading<T>>,
    pub asks: mpsc::UnboundedReceiver<Ask<A>>,
}

impl<T, A> Line<T, A> {
    /// The next request somebody is still waiting for. One that was given up
    /// on is dropped: they have been told it failed, so it must not happen later.
    pub async fn ask(&mut self) -> Option<Ask<A>> {
        loop {
            let ask = self.asks.recv().await?;
            if !ask.1.is_closed() {
                return Some(ask);
            }
        }
    }
    pub fn refuse_all(&mut self, why: &str) {
        while let Ok((_, answer)) = self.asks.try_recv() {
            let _ = answer.send(Err(why.into()));
        }
    }
}

impl<T: Clone + PartialEq + Default, A> Line<T, A> {
    /// Publishes only real changes, except for the heartbeat once a second.
    pub fn heard(&self, data: &T) {
        let now = now_ms();
        self.out.send_if_modified(|r| {
            let same = r.up && r.problem.is_none() && r.data == *data;
            if same && now - r.heard_ms < 1000 {
                return false;
            }
            *r = Reading { up: true, problem: None, heard_ms: now, data: data.clone() };
            true
        });
    }
    pub fn lost(&self, why: impl Into<String>) {
        let why = why.into();
        self.out.send_if_modified(|r| {
            let change = r.up || r.problem.as_ref() != Some(&why);
            r.up = false;
            r.problem = Some(why);
            change
        });
    }
}

pub(crate) fn open<T, A, F, Fut>(run: F) -> Connection<T, A>
where
    T: Clone + Default + Send + Sync + 'static,
    A: Send + 'static,
    F: FnOnce(Line<T, A>) -> Fut,
    Fut: std::future::Future<Output = ()> + Send + 'static,
{
    let (out, reading) = watch::channel(Reading::default());
    let (asks, rx) = mpsc::unbounded_channel();
    Connection { reading, asks, task: tokio::spawn(run(Line { out, asks: rx })) }
}

/// "192.168.1.30" or "192.168.1.30:5000", with the usual port filled in.
pub(crate) fn address(host: &str, port: u16) -> String {
    let h = host.trim();
    if h.contains(':') {
        h.to_string()
    } else {
        format!("{h}:{port}")
    }
}

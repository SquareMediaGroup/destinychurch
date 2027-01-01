//! Avolites Titan's web API (HTTP 4430), as written at api.avolites.com/19.2.
//! Plays looks that exist in Titan, by the names in Titan. It never makes or
//! changes one, and has no way to.

use std::time::Duration;

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::time::{interval, sleep, MissedTickBehavior};

use crate::{address, open, Answer, Connection, Line};

pub const PORT: u16 = 4430;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Look {
    pub id: i64,
    pub name: String,
    pub on: bool,
    /// "cue", "list" or "chase". A list has steps to go through.
    pub kind: String,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Lights {
    pub version: String,
    pub show: String,
    pub looks: Vec<Look>,
    /// The desk is blacked out. None when this Titan doesn't say.
    pub dark: Option<bool>,
    /// The grand master, 0 to 1.
    pub master: Option<f32>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "titan", rename_all = "snake_case")]
pub enum Act {
    /// With `fade`, a list's step takes that many seconds. Other looks keep
    /// the time recorded in Titan, which has no other way.
    Play { id: i64, fade: Option<f32> },
    /// Lets a look go over this many seconds, or over its own time.
    Release { id: i64, fade: Option<f32> },
    /// A list's next or last step.
    Step { id: i64, back: bool },
    Level { id: i64, level: f32 },
}

pub type Titan = Connection<Lights, Act>;

pub fn connect(host: &str) -> Titan {
    let base = format!("http://{}/titan", address(host, PORT));
    open(move |line| run(base, line))
}

/// Why a request failed, which decides whether it is safe to send again.
enum Bad {
    /// It never left: nothing can have happened.
    NotSent,
    /// It left, and nothing came back: it may well have happened.
    Silent,
    /// Titan refused it.
    No(String),
}
impl From<Bad> for String {
    fn from(b: Bad) -> String {
        match b {
            Bad::No(why) => why,
            _ => "Titan isn't answering. Check it is open on the lighting PC.".into(),
        }
    }
}

async fn get(http: &Client, url: String) -> Result<String, Bad> {
    let r = http.get(url).send().await.map_err(|e| if e.is_connect() { Bad::NotSent } else { Bad::Silent })?;
    let ok = r.status().is_success();
    let body = r.text().await.unwrap_or_default();
    // Titan explains itself in the body of a refusal.
    if ok { Ok(body) } else { Err(Bad::No(format!("Titan said no. {}", body.chars().take(120).collect::<String>()).trim().to_string())) }
}

/// Playbacks are the looks. Titan calls the same field Legend or legend, by version.
fn looks(handles: &Value) -> Vec<Look> {
    let either = |h: &Value, a: &str, b: &str| if h[a].is_null() { h[b].clone() } else { h[a].clone() };
    handles
        .as_array()
        .into_iter()
        .flatten()
        .filter(|h| is_look(h))
        .filter_map(|h| {
            let name = either(h, "Legend", "legend").as_str()?.split_whitespace().collect::<Vec<_>>().join(" ");
            let kind = match h["type"].as_str()? { "cueListHandle" => "list", "chaseHandle" => "chase", _ => "cue" }.to_string();
            Some(Look { kind, id: h["titanId"].as_i64()?, on: either(h, "Active", "active").as_bool().unwrap_or(false), name }).filter(|l| !l.name.is_empty())
        })
        .collect()
}

fn is_look(h: &Value) -> bool {
    h["type"].as_str().is_some_and(|t| matches!(t, "cueHandle" | "cueListHandle" | "chaseHandle" | "playbackHandle"))
}

struct Titan1 {
    http: Client,
    base: String,
    /// The parts of the desk that hold looks. Shows differ, so it is asked.
    groups: Vec<String>,
}

async fn run(base: String, mut line: Line<Lights, Act>) {
    let mut t = Titan1 { http: Client::builder().timeout(Duration::from_secs(3)).build().unwrap_or_default(), base, groups: vec![] };
    let mut now = Lights::default();
    let mut tick = interval(Duration::from_millis(800));
    tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
    let mut round = 0u32;
    loop {
        tokio::select! {
            _ = tick.tick() => match t.look(&mut now, round % 20 == 0).await {
                Ok(()) => { line.heard(&now); round += 1; }
                Err(why) => { line.lost(why); line.refuse_all("Titan isn't answering."); now = Lights::default(); round = 0; sleep(Duration::from_secs(1)).await; }
            },
            Some((act, answer)) = line.ask() => {
                let done = t.obey(&now, act).await;
                if done.is_ok() && t.look(&mut now, false).await.is_ok() { line.heard(&now) }
                let _ = answer.send(done);
            }
        }
    }
}

impl Titan1 {
    async fn get(&self, path: &str) -> Result<String, Bad> {
        get(&self.http, format!("{}{path}", self.base)).await
    }
    /// Once more, only if the first can't have arrived. Sending a step twice
    /// would move two.
    async fn press(&self, path: &str) -> Result<String, Bad> {
        match self.get(path).await {
            Err(Bad::NotSent) => self.get(path).await,
            r => r,
        }
    }
    async fn handles(&self, group: &str) -> Result<Value, String> {
        serde_json::from_str(&self.get(&format!("/handles{group}")).await?).map_err(|_| "Titan's list of looks made no sense.".to_string())
    }
    async fn look(&mut self, now: &mut Lights, slow: bool) -> Answer {
        if now.version.is_empty() {
            now.version = self.get("/get/System/SoftwareVersion").await?.trim_matches('"').to_string();
        }
        if slow || self.groups.is_empty() {
            now.show = self.get("/get/Show/ShowName").await?.trim_matches('"').to_string();
            let all = self.handles("").await?;
            self.groups.clear();
            for h in all.as_array().into_iter().flatten().filter(|h| is_look(h)) {
                let g = h["handleLocation"]["group"].as_str().unwrap_or_default();
                // Only ever a plain word in an address.
                if !g.is_empty() && g.chars().all(|c| c.is_ascii_alphanumeric()) && !self.groups.iter().any(|x| x == g) {
                    self.groups.push(g.to_string());
                }
            }
            now.looks = looks(&all);
            // Older versions don't have these two.
            now.dark = self.get("/get/2/Masters/IsDeskBlackedOut").await.ok().and_then(|b| b.trim().to_lowercase().parse().ok());
            now.master = self.get("/get/2/Masters/GrandMasterOutputLevel").await.ok().and_then(|b| b.trim().parse().ok());
            return Ok(());
        }
        let mut all = vec![];
        for g in &self.groups {
            all.extend(looks(&self.handles(&format!("/{g}")).await?));
        }
        now.looks = all;
        Ok(())
    }
    async fn obey(&self, now: &Lights, act: Act) -> Answer {
        let (Act::Play { id, .. } | Act::Release { id, .. } | Act::Step { id, .. } | Act::Level { id, .. }) = act;
        let l = now.looks.iter().find(|l| l.id == id).ok_or("That look isn't in Titan any more.")?;
        let secs = |f: f32| f.clamp(0.0, 60.0);
        let sent = match act {
            Act::Play { fade: Some(f), .. } if l.kind == "list" => self.press(&format!("/script/2/CueLists/PlayWithTime?handle_titanId={id}&time={}", secs(f))).await,
            Act::Play { .. } if l.kind == "list" && l.on => self.press(&format!("/script/2/CueLists/Play?handle_titanId={id}")).await,
            Act::Play { .. } => self.press(&format!("/script/2/Playbacks/FirePlaybackAtLevel?handle_titanId={id}&level_level=1&alwaysRefire=false")).await,
            Act::Release { fade, .. } => {
                let r = self.press(&format!("/script/2/Playbacks/ReleasePlayback?handle_titanId={id}&fadeTime={}&useMasterReleaseTime={}", secs(fade.unwrap_or(2.0)), fade.is_none())).await;
                // An older Titan only has the sudden way.
                if matches!(r, Err(Bad::No(_))) { self.press(&format!("/script/2/Playbacks/KillPlayback?handle_titanId={id}")).await } else { r }
            }
            Act::Step { .. } if l.kind != "list" => Err(Bad::No("Only a cue list has steps.".into())),
            Act::Step { back, .. } => self.press(&format!("/script/2/CueLists/{}?handle_titanId={id}", if back { "GoBack" } else { "Play" })).await,
            Act::Level { level, .. } => self.press(&format!("/script/2/Playbacks/SetPlaybackLevel?srcHandle_titanId={id}&level_level={}", level.clamp(0.0, 1.0))).await,
        };
        sent.map(drop).map_err(String::from)
    }
}

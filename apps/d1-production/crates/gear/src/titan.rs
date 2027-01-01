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
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Lights {
    pub version: String,
    pub show: String,
    pub looks: Vec<Look>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "titan", rename_all = "snake_case")]
pub enum Act {
    Play { id: i64 },
    Release { id: i64 },
}

pub type Titan = Connection<Lights, Act>;

pub fn connect(host: &str) -> Titan {
    let base = format!("http://{}/titan", address(host, PORT));
    open(move |line| run(base, line))
}

async fn get(http: &Client, url: String) -> Result<String, String> {
    let r = http.get(url).send().await.map_err(|_| "Titan isn't answering. Check it is open on the lighting PC.".to_string())?;
    let ok = r.status().is_success();
    let body = r.text().await.unwrap_or_default();
    // Titan explains itself in the body of a refusal.
    if ok { Ok(body) } else { Err(format!("Titan said no. {}", body.chars().take(120).collect::<String>()).trim().to_string()) }
}

/// Playbacks are the looks. Titan calls the same field Legend or legend, by version.
fn looks(handles: &Value) -> Vec<Look> {
    let either = |h: &Value, a: &str, b: &str| if h[a].is_null() { h[b].clone() } else { h[a].clone() };
    handles
        .as_array()
        .into_iter()
        .flatten()
        .filter(|h| h["type"].as_str().is_some_and(|t| matches!(t, "cueHandle" | "cueListHandle" | "chaseHandle" | "playbackHandle")))
        .filter_map(|h| {
            let name = either(h, "Legend", "legend").as_str()?.split_whitespace().collect::<Vec<_>>().join(" ");
            Some(Look { id: h["titanId"].as_i64()?, on: either(h, "Active", "active").as_bool().unwrap_or(false), name }).filter(|l| !l.name.is_empty())
        })
        .collect()
}

async fn run(base: String, mut line: Line<Lights, Act>) {
    let http = Client::builder().timeout(Duration::from_secs(2)).build().unwrap_or_default();
    let mut now = Lights::default();
    let mut tick = interval(Duration::from_millis(800));
    tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
    loop {
        tokio::select! {
            _ = tick.tick() => match look(&http, &base, &mut now).await {
                Ok(()) => line.heard(&now),
                Err(why) => { line.lost(why); now = Lights::default(); sleep(Duration::from_secs(1)).await; }
            },
            Some((act, answer)) = line.asks.recv() => {
                let (id, url) = match act {
                    Act::Play { id } => (id, format!("{base}/script/Playbacks/FirePlaybackAtLevel?titanId={id}&level=1.0&bool=false")),
                    Act::Release { id } => (id, format!("{base}/script/Playbacks/KillPlayback?titanId={id}")),
                };
                let done = if now.looks.iter().any(|l| l.id == id) { get(&http, url).await.map(drop) } else { Err("That look isn't in Titan any more.".into()) };
                if done.is_ok() && look(&http, &base, &mut now).await.is_ok() { line.heard(&now) }
                let _ = answer.send(done);
            }
        }
    }
}

async fn look(http: &Client, base: &str, now: &mut Lights) -> Answer {
    if now.version.is_empty() {
        now.version = get(http, format!("{base}/get/System/SoftwareVersion")).await?.trim_matches('"').to_string();
    }
    now.show = get(http, format!("{base}/get/Show/ShowName")).await?.trim_matches('"').to_string();
    let h = get(http, format!("{base}/handles/Playbacks")).await?;
    now.looks = looks(&serde_json::from_str(&h).map_err(|_| "Titan's list of looks made no sense.".to_string())?);
    Ok(())
}

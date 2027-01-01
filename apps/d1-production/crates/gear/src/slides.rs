//! ProPresenter 7.9 and later, through its own network API (Settings >
//! Network). Songs and slides are still made and fixed in ProPresenter.

use std::time::Duration;

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::time::{interval, sleep, MissedTickBehavior};

use crate::{address, open, Answer, Connection, Line};

pub const PORT: u16 = 1025;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Slide {
    pub text: String,
    /// "Verse 1", on the first slide of a group.
    pub group: String,
    pub colour: String,
    pub enabled: bool,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Entry {
    pub id: String,
    pub name: String,
    /// presentation, media, header, placeholder
    pub kind: String,
    /// What a song or deck in the playlist opens.
    pub opens: String,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Timer {
    pub id: String,
    pub name: String,
    pub time: String,
    pub state: String,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Slides {
    pub version: String,
    pub open_id: String,
    pub open_name: String,
    pub slides: Vec<Slide>,
    /// Which slide is showing.
    pub at: Option<usize>,
    pub playlist_name: String,
    pub playlist_id: String,
    pub playlist: Vec<Entry>,
    pub timers: Vec<Timer>,
    pub stage_message: String,
    /// The hall screens are on.
    pub screens_on: bool,
    /// Something is on the slide layer.
    pub showing: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "slides", rename_all = "snake_case")]
pub enum Act {
    Next,
    Back,
    Slide { at: usize },
    /// Shows a playlist entry from its first slide.
    Play { entry: String },
    /// Sets a countdown's length and starts it.
    Timer { id: String, seconds: i64 },
    StopTimer { id: String },
    StageMessage { text: String },
    ClearStage,
    ClearSlide,
}

pub type ProPresenter = Connection<Slides, Act>;

pub fn connect(host: &str) -> ProPresenter {
    let base = format!("http://{}", address(host, PORT));
    open(move |line| run(base, line))
}

struct Pro {
    http: Client,
    base: String,
}
impl Pro {
    async fn get(&self, path: &str) -> Result<Value, String> {
        let r = self.http.get(format!("{}{path}", self.base)).send().await.map_err(|_| "ProPresenter isn't answering. Check it is open and its network is on.".to_string())?;
        if !r.status().is_success() {
            return Err(format!("ProPresenter said no ({}).", r.status().as_u16()));
        }
        let body = r.text().await.unwrap_or_default();
        Ok(if body.trim().is_empty() { Value::Null } else { serde_json::from_str(&body).unwrap_or(Value::Null) })
    }
    async fn put(&self, path: &str, body: Value) -> Answer {
        let r = self.http.put(format!("{}{path}", self.base)).json(&body).send().await.map_err(|_| "ProPresenter isn't answering.".to_string())?;
        if r.status().is_success() { Ok(()) } else { Err(format!("ProPresenter said no ({}).", r.status().as_u16())) }
    }
}

fn s(v: &Value) -> String {
    v.as_str().unwrap_or_default().to_string()
}
fn colour(v: &Value) -> String {
    let c = |k: &str| (v[k].as_f64().unwrap_or(0.0).clamp(0.0, 1.0) * 255.0) as u8;
    if v.is_object() { format!("#{:02x}{:02x}{:02x}", c("red"), c("green"), c("blue")) } else { String::new() }
}

fn slides_in(p: &Value) -> Vec<Slide> {
    let mut out = vec![];
    for g in p["groups"].as_array().into_iter().flatten() {
        for (n, x) in g["slides"].as_array().into_iter().flatten().enumerate() {
            out.push(Slide { text: s(&x["text"]), group: if n == 0 { s(&g["name"]) } else { String::new() }, colour: colour(&g["color"]), enabled: x["enabled"].as_bool().unwrap_or(true) });
        }
    }
    out
}

async fn run(base: String, mut line: Line<Slides, Act>) {
    let http = Client::builder().timeout(Duration::from_secs(2)).build().unwrap_or_default();
    let pro = Pro { http, base };
    let mut now = Slides::default();
    let mut tick = interval(Duration::from_millis(350));
    tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
    let mut round = 0u32;
    loop {
        tokio::select! {
            _ = tick.tick() => {
                let slow = round % 6 == 0;
                match look(&pro, &mut now, slow).await {
                    Ok(()) => { line.heard(&now); round += 1; }
                    Err(why) => { line.lost(why); round = 0; sleep(Duration::from_secs(1)).await; }
                }
            }
            Some((act, answer)) = line.asks.recv() => {
                let done = obey(&pro, &now, act).await;
                // Look straight away, so the screen follows the press.
                if done.is_ok() && look(&pro, &mut now, true).await.is_ok() { line.heard(&now) }
                let _ = answer.send(done);
            }
        }
    }
}

async fn look(pro: &Pro, now: &mut Slides, slow: bool) -> Answer {
    let at = pro.get("/v1/presentation/slide_index").await?;
    let p = &at["presentation_index"];
    now.at = p["index"].as_u64().map(|n| n as usize);
    let id = s(&p["presentation_id"]["uuid"]);
    if id != now.open_id || (slow && !id.is_empty()) {
        let open = pro.get("/v1/presentation/active").await?;
        now.open_id = id;
        now.open_name = s(&open["presentation"]["id"]["name"]);
        now.slides = slides_in(&open["presentation"]);
    }
    if !slow {
        return Ok(());
    }
    if now.version.is_empty() {
        now.version = s(&pro.get("/version").await?["host_description"]);
    }
    now.timers = pro.get("/v1/timers/current").await?.as_array().into_iter().flatten().map(|t| Timer { id: s(&t["id"]["uuid"]), name: s(&t["id"]["name"]), time: s(&t["time"]), state: s(&t["state"]) }).collect();
    now.stage_message = s(&pro.get("/v1/stage/message").await?);
    now.screens_on = pro.get("/v1/status/audience_screens").await?.as_bool().unwrap_or(false);
    now.showing = pro.get("/v1/status/layers").await?["slide"].as_bool().unwrap_or(false);
    let list = pro.get("/v1/playlist/active").await?;
    let list = &list["presentation"]["playlist"];
    now.playlist_id = s(&list["uuid"]);
    now.playlist_name = s(&list["name"]);
    now.playlist = if now.playlist_id.is_empty() {
        vec![]
    } else {
        pro.get(&format!("/v1/playlist/{}", now.playlist_id)).await?["items"].as_array().into_iter().flatten().map(|i| Entry { id: s(&i["id"]["uuid"]), name: s(&i["id"]["name"]), kind: s(&i["type"]), opens: s(&i["presentation_info"]["presentation_uuid"]) }).collect()
    };
    Ok(())
}

async fn obey(pro: &Pro, now: &Slides, act: Act) -> Answer {
    // Only ids ProPresenter gave us ever go into an address.
    match act {
        Act::Next => pro.get("/v1/trigger/next").await.map(drop),
        Act::Back => pro.get("/v1/trigger/previous").await.map(drop),
        Act::Slide { at } if at < now.slides.len() => pro.get(&format!("/v1/presentation/active/{at}/trigger")).await.map(drop),
        Act::Slide { .. } => Err("There is no such slide.".into()),
        Act::Play { entry } => {
            let at = now.playlist.iter().position(|e| e.id == entry).ok_or("That isn't in the playlist any more.")?;
            pro.get(&format!("/v1/playlist/{}/{at}/trigger", now.playlist_id)).await.map(drop)
        }
        Act::Timer { id, seconds } => {
            let t = now.timers.iter().find(|t| t.id == id).ok_or("That timer isn't in ProPresenter any more.")?;
            // Stop first: changing a running timer doesn't restart it.
            pro.get(&format!("/v1/timer/{id}/stop")).await?;
            pro.put(&format!("/v1/timer/{id}"), json!({"id": {"uuid": id, "name": t.name, "index": 0}, "allows_overrun": true, "countdown": {"duration": seconds.clamp(0, 86_400)}})).await?;
            pro.get(&format!("/v1/timer/{id}/reset")).await?;
            pro.get(&format!("/v1/timer/{id}/start")).await.map(drop)
        }
        Act::StopTimer { id } => {
            if !now.timers.iter().any(|t| t.id == id) {
                return Err("That timer isn't in ProPresenter any more.".into());
            }
            pro.get(&format!("/v1/timer/{id}/stop")).await.map(drop)
        }
        Act::StageMessage { text } => pro.put("/v1/stage/message", Value::String(text)).await,
        Act::ClearStage => {
            let r = pro.http.delete(format!("{}/v1/stage/message", pro.base)).send().await.map_err(|_| "ProPresenter isn't answering.".to_string())?;
            if r.status().is_success() { Ok(()) } else { Err("ProPresenter wouldn't clear the stage message.".into()) }
        }
        Act::ClearSlide => pro.get("/v1/clear/layer/slide").await.map(drop),
    }
}

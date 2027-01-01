//! ProPresenter 7.9 and later, through its own network API (Settings >
//! Network). Songs and slides are still made and fixed in ProPresenter.

use std::time::Duration;

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::time::{interval, sleep, MissedTickBehavior};

use crate::{address, open, Answer, Connection, Line, Pick};

pub const PORT: u16 = 1025;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Slide {
    pub text: String,
    /// "Verse 1", on the first slide of a group.
    pub group: String,
    pub colour: String,
    pub enabled: bool,
    /// What the slide's maker wrote under it.
    pub notes: String,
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
    /// Every layer with something on it: slide, media, messages, props...
    pub layers: Vec<String>,
    /// The video playing now, and how far in it is.
    pub video: Option<Video>,
    pub looks: Vec<Pick>,
    pub macros: Vec<Pick>,
    pub props: Vec<Pick>,
    pub clears: Vec<Pick>,
    pub inputs: Vec<Pick>,
    pub messages: Vec<Notice>,
    pub stage: Vec<StageScreen>,
    pub layouts: Vec<Pick>,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Video {
    pub name: String,
    pub seconds: i64,
    pub at: i64,
    pub playing: bool,
}
/// A message ProPresenter can put over the picture, like a car to move.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Notice {
    pub id: String,
    pub name: String,
    pub text: String,
    /// The blanks to fill in.
    pub blanks: Vec<String>,
}
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct StageScreen {
    pub id: String,
    pub name: String,
    /// The layout it shows now.
    pub layout: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Layer {
    Audio,
    Props,
    Messages,
    Announcements,
    Slide,
    Media,
    VideoInput,
}
impl Layer {
    fn word(self) -> &'static str {
        match self {
            Layer::Audio => "audio",
            Layer::Props => "props",
            Layer::Messages => "messages",
            Layer::Announcements => "announcements",
            Layer::Slide => "slide",
            Layer::Media => "media",
            Layer::VideoInput => "video_input",
        }
    }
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
    /// More or less time on a timer that is running.
    AddTime { id: String, seconds: i64 },
    StageMessage { text: String },
    ClearStage,
    ClearSlide,
    Clear { layer: Layer },
    ClearGroup { id: String },
    Look { id: String },
    Macro { id: String },
    Prop { id: String, on: bool },
    /// Shows a message, with its blanks filled in.
    Message { id: String, words: Vec<(String, String)> },
    HideMessage { id: String },
    StageLayout { screen: String, layout: String },
    Input { id: String },
    /// The video on screen.
    Video { play: bool },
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
    async fn post(&self, path: &str, body: Value) -> Answer {
        let r = self.http.post(format!("{}{path}", self.base)).json(&body).send().await.map_err(|_| "ProPresenter isn't answering.".to_string())?;
        if r.status().is_success() { Ok(()) } else { Err(format!("ProPresenter said no ({}).", r.status().as_u16())) }
    }
    /// For the extras: an older ProPresenter without one just has none.
    async fn maybe(&self, path: &str) -> Value {
        self.get(path).await.unwrap_or(Value::Null)
    }
    async fn picks(&self, path: &str) -> Vec<Pick> {
        list_of(&self.maybe(path).await).iter().map(|x| {
            let id = if x["id"].is_object() { &x["id"] } else { x };
            Pick { id: s(&id["uuid"]), name: s(&id["name"]), on: x["is_active"].as_bool().unwrap_or(false), colour: colour(&x["color"]) }
        }).filter(|p| !p.id.is_empty()).collect()
    }
}

/// A slide as a small JPEG. `deck` is the open presentation's id.
pub async fn picture(host: &str, deck: &str, at: usize) -> Result<Vec<u8>, String> {
    if deck.is_empty() || !deck.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("There is no such slide.".into());
    }
    let http = Client::builder().timeout(Duration::from_secs(4)).build().unwrap_or_default();
    let r = http.get(format!("http://{}/v1/presentation/{deck}/thumbnail/{at}?quality=320&thumbnail_type=jpeg", address(host, PORT))).send().await.map_err(|_| "ProPresenter isn't answering.".to_string())?;
    if !r.status().is_success() {
        return Err("ProPresenter has no picture of that slide.".into());
    }
    let b = r.bytes().await.map_err(|_| "The picture didn't arrive.".to_string())?;
    if b.len() < 4_000_000 { Ok(b.to_vec()) } else { Err("That picture is too big.".into()) }
}

/// Enough to recognise a slide by. A whole book of notes on one slide would
/// otherwise go round the booth every time anything changed.
fn cap(v: &Value, most: usize) -> String {
    v.as_str().unwrap_or_default().chars().take(most).collect()
}
fn list_of(v: &Value) -> &[Value] {
    v.as_array().map_or(&[], Vec::as_slice)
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
            out.push(Slide { text: cap(&x["text"], 400), group: if n == 0 { s(&g["name"]) } else { String::new() }, colour: colour(&g["color"]), enabled: x["enabled"].as_bool().unwrap_or(true), notes: cap(&x["notes"], 200) });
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
                let (slow, rare) = (round % 6 == 0, round % 30 == 0);
                if rare && round > 0 { extras(&pro, &mut now).await }
                match look(&pro, &mut now, slow).await {
                    Ok(()) => {
                        line.heard(&now);
                        // The lists come after the slides, which matter more.
                        if round == 0 { extras(&pro, &mut now).await; line.heard(&now); }
                        round += 1;
                    }
                    Err(why) => { line.lost(why); line.refuse_all("ProPresenter isn't answering."); round = 0; sleep(Duration::from_secs(1)).await; }
                }
            }
            Some((act, answer)) = line.ask() => {
                let lists = matches!(act, Act::Look { .. } | Act::Prop { .. } | Act::StageLayout { .. });
                let done = obey(&pro, &now, act).await;
                if done.is_ok() && lists { extras(&pro, &mut now).await }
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
    let layers = pro.get("/v1/status/layers").await?;
    now.layers = layers.as_object().into_iter().flatten().filter(|(_, on)| on.as_bool() == Some(true)).map(|(k, _)| k.clone()).collect();
    now.showing = now.layers.iter().any(|l| l == "slide");
    let v = pro.maybe("/v1/transport/presentation/current").await;
    let seconds = v["duration"].as_f64().unwrap_or(0.0);
    now.video = if seconds > 0.0 && now.layers.iter().any(|l| l == "media") {
        let at = pro.maybe("/v1/transport/presentation/time").await.as_f64().unwrap_or(0.0);
        Some(Video { name: s(&v["name"]), seconds: seconds.round() as i64, at: at.round() as i64, playing: v["is_playing"].as_bool().unwrap_or(false) })
    } else {
        None
    };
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

/// What only changes when somebody edits ProPresenter, plus what is picked.
async fn extras(pro: &Pro, now: &mut Slides) {
    let live = s(&pro.maybe("/v1/look/current").await["id"]["name"]);
    now.looks = pro.picks("/v1/looks").await;
    for l in &mut now.looks {
        l.on = l.name == live;
    }
    now.macros = pro.picks("/v1/macros").await;
    now.props = pro.picks("/v1/props").await;
    now.clears = pro.picks("/v1/clear/groups").await;
    now.inputs = pro.picks("/v1/video_inputs").await;
    now.layouts = pro.picks("/v1/stage/layouts").await;
    now.stage = list_of(&pro.maybe("/v1/stage/layout_map").await).iter().map(|m| StageScreen { id: s(&m["screen"]["uuid"]), name: s(&m["screen"]["name"]), layout: s(&m["layout"]["uuid"]) }).filter(|x| !x.id.is_empty()).collect();
    now.messages = list_of(&pro.maybe("/v1/messages").await)
        .iter()
        .map(|m| Notice { id: s(&m["id"]["uuid"]), name: s(&m["id"]["name"]), text: s(&m["message"]), blanks: list_of(&m["tokens"]).iter().filter(|t| t["text"].is_object()).map(|t| s(&t["name"])).collect() })
        .collect();
}

async fn obey(pro: &Pro, now: &Slides, act: Act) -> Answer {
    fn known(all: &[Pick], id: &str) -> Answer {
        if all.iter().any(|p| p.id == id) { Ok(()) } else { Err("That isn't in ProPresenter any more.".into()) }
    }
    // Only ids ProPresenter gave us ever go into an address.
    match act {
        Act::Next => pro.get("/v1/trigger/next").await.map(drop),
        Act::Back => pro.get("/v1/trigger/previous").await.map(drop),
        Act::Slide { at } if at < now.slides.len() => pro.get(&format!("/v1/presentation/active/{at}/trigger")).await.map(drop),
        Act::Slide { .. } => Err("There is no such slide.".into()),
        Act::Play { entry } => {
            // By where it is now: somebody may just have moved things about.
            let list = pro.get(&format!("/v1/playlist/{}", now.playlist_id)).await?;
            let at = list_of(&list["items"]).iter().position(|e| e["id"]["uuid"] == entry.as_str()).ok_or("That isn't in the playlist any more.")?;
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
        Act::Clear { layer } => pro.get(&format!("/v1/clear/layer/{}", layer.word())).await.map(drop),
        Act::ClearGroup { id } => {
            known(&now.clears, &id)?;
            pro.get(&format!("/v1/clear/group/{id}/trigger")).await.map(drop)
        }
        Act::Look { id } => {
            known(&now.looks, &id)?;
            pro.get(&format!("/v1/look/{id}/trigger")).await.map(drop)
        }
        Act::Macro { id } => {
            known(&now.macros, &id)?;
            pro.get(&format!("/v1/macro/{id}/trigger")).await.map(drop)
        }
        Act::Prop { id, on } => {
            known(&now.props, &id)?;
            pro.get(&format!("/v1/prop/{id}/{}", if on { "trigger" } else { "clear" })).await.map(drop)
        }
        Act::Input { id } => {
            known(&now.inputs, &id)?;
            pro.get(&format!("/v1/video_inputs/{id}/trigger")).await.map(drop)
        }
        Act::Message { id, words } => {
            let m = now.messages.iter().find(|m| m.id == id).ok_or("That message isn't in ProPresenter any more.")?;
            let fill: Vec<Value> = words.iter().filter(|(k, _)| m.blanks.contains(k)).map(|(k, v)| json!({"name": k, "text": {"text": v}})).collect();
            pro.post(&format!("/v1/message/{id}/trigger"), Value::Array(fill)).await
        }
        Act::HideMessage { id } => {
            now.messages.iter().find(|m| m.id == id).ok_or("That message isn't in ProPresenter any more.")?;
            pro.get(&format!("/v1/message/{id}/clear")).await.map(drop)
        }
        Act::StageLayout { screen, layout } => {
            known(&now.layouts, &layout)?;
            now.stage.iter().find(|x| x.id == screen).ok_or("That stage screen isn't in ProPresenter any more.")?;
            pro.get(&format!("/v1/stage/screen/{screen}/layout/{layout}")).await.map(drop)
        }
        Act::AddTime { id, seconds } => {
            now.timers.iter().find(|t| t.id == id).ok_or("That timer isn't in ProPresenter any more.")?;
            pro.get(&format!("/v1/timer/{id}/increment/{}", seconds.clamp(-3600, 3600))).await.map(drop)
        }
        Act::Video { play } => pro.get(&format!("/v1/transport/presentation/{}", if play { "play" } else { "pause" })).await.map(drop),
    }
}

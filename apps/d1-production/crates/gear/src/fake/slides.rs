//! A pretend ProPresenter (its song is two old hymns, long out of copyright): one playlist, two songs and a video, two timers.

use std::sync::{Arc, Mutex};

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{json, Value};

#[derive(Clone)]
pub struct Pro {
    pub entry: usize,
    pub slide: Option<usize>,
    pub timer: (i64, &'static str),
    pub stage: String,
    pub look: String,
    pub prop: bool,
    pub layout: String,
    pub message: Option<Value>,
    pub got: Vec<String>,
}
type Shared = Arc<Mutex<Pro>>;

const DECKS: [(&str, &str, &[(&str, &[&str])]); 3] = [
    ("deck-a", "Song one", &[("Verse 1", &["Amazing grace how sweet the sound\nThat saved a wretch like me", "I once was lost but now am found\nWas blind but now I see"]), ("Chorus", &["Praise God from whom all blessings flow\nPraise Him all creatures here below"]), ("Verse 2", &["'Twas grace that taught my heart to fear\nAnd grace my fears relieved", "How precious did that grace appear\nThe hour I first believed"])]),
    ("deck-b", "Church news", &[("", &["Church news"])]),
    ("deck-c", "Sermon", &[("", &["Title", "Point one", "Point two", "Point three"])]),
];

fn index(p: &Pro) -> Value {
    json!({"presentation_index": p.slide.map(|i| json!({"index": i, "presentation_id": {"uuid": DECKS[p.entry].0, "name": DECKS[p.entry].1, "index": 0}}))})
}
fn id(uuid: &str, name: &str) -> Value {
    json!({"uuid": uuid, "name": name, "index": 0})
}
async fn post(State(s): State<Shared>, Path(path): Path<String>, Json(body): Json<Value>) -> StatusCode {
    if path != "message/message-1/trigger" {
        return StatusCode::NOT_FOUND;
    }
    s.lock().unwrap().message = Some(body);
    StatusCode::NO_CONTENT
}
fn count(p: &Pro) -> usize {
    DECKS[p.entry].2.iter().map(|g| g.1.len()).sum()
}

async fn any(State(s): State<Shared>, Path(path): Path<String>) -> Response {
    let mut p = s.lock().unwrap();
    let parts: Vec<&str> = path.split('/').collect();
    if !path.starts_with("status") && !path.ends_with("slide_index") && !path.ends_with("active") && !path.ends_with("current") && !path.ends_with("message") {
        p.got.push(path.clone());
    }
    let ok = StatusCode::NO_CONTENT.into_response();
    let timer = |p: &Pro| json!([{"id": {"uuid": "timer-1", "name": "Segment", "index": 0}, "time": format!("{:02}:{:02}:{:02}", p.timer.0 / 3600, p.timer.0 / 60 % 60, p.timer.0 % 60), "state": p.timer.1}]);
    match parts.as_slice() {
        ["presentation", "slide_index"] => Json(index(&p)).into_response(),
        ["presentation", "active"] => {
            let d = DECKS[p.entry];
            let groups: Vec<Value> = d.2.iter().map(|(g, slides)| json!({"name": g, "color": {"red": 0.2, "green": 0.4, "blue": 0.8, "alpha": 1}, "slides": slides.iter().map(|t| json!({"enabled": true, "notes": "", "text": t, "label": "", "size": {"width": 1920, "height": 1080}})).collect::<Vec<_>>()})).collect();
            Json(json!({"presentation": {"id": {"uuid": d.0, "name": d.1, "index": 0}, "groups": groups}})).into_response()
        }
        ["presentation", "active", at, "trigger"] => match at.parse() {
            Ok(at) if at < count(&p) => {
                p.slide = Some(at);
                ok
            }
            _ => StatusCode::BAD_REQUEST.into_response(),
        },
        ["trigger", "next"] => {
            p.slide = Some(p.slide.map_or(0, |i| (i + 1).min(count(&p) - 1)));
            ok
        }
        ["trigger", "previous"] => {
            p.slide = Some(p.slide.map_or(0, |i| i.saturating_sub(1)));
            ok
        }
        ["playlist", "active"] => Json(json!({"presentation": {"playlist": {"uuid": "list-1", "name": "Sunday", "index": 0}, "item": null}, "announcements": {}})).into_response(),
        ["playlist", "list-1"] => Json(json!({"id": {"uuid": "list-1", "name": "Sunday", "index": 0}, "items": DECKS.iter().enumerate().map(|(i, d)| json!({"id": {"uuid": format!("entry-{i}"), "name": d.1, "index": i}, "type": "presentation", "presentation_info": {"presentation_uuid": d.0}})).collect::<Vec<_>>()})).into_response(),
        ["playlist", "list-1", at, "trigger"] => match at.parse::<usize>() {
            Ok(at) if at < DECKS.len() => {
                p.entry = at;
                p.slide = Some(0);
                ok
            }
            _ => StatusCode::BAD_REQUEST.into_response(),
        },
        ["timers", "current"] => Json(timer(&p)).into_response(),
        ["timer", "timer-1", what] => {
            p.timer.1 = match *what {
                "start" => "running",
                _ => "stopped",
            };
            ok
        }
        ["timer", "timer-1", "increment", by] => {
            p.timer.0 += by.parse::<i64>().unwrap_or(0);
            ok
        }
        ["looks"] => Json(json!([{"id": id("look-1", "Everywhere"), "screens": []}, {"id": id("look-2", "Stream words only"), "screens": []}])).into_response(),
        ["look", "current"] => Json(json!({"id": id("live", &p.look), "screens": []})).into_response(),
        ["look", which, "trigger"] => {
            p.look = if *which == "look-1" { "Everywhere" } else { "Stream words only" }.into();
            ok
        }
        ["macros"] => Json(json!([{"id": id("macro-1", "House lights"), "color": {"red": 1, "green": 0, "blue": 0, "alpha": 1}, "actions": []}])).into_response(),
        ["macro", "macro-1", "trigger"] => ok,
        ["props"] => Json(json!([{"id": id("prop-1", "Logo"), "is_active": p.prop, "auto_clear_enabled": false}])).into_response(),
        ["prop", "prop-1", what] => {
            p.prop = *what == "trigger";
            ok
        }
        ["clear", "groups"] => Json(json!([{"id": id("clear-1", "Words"), "layers": ["presentation"]}])).into_response(),
        ["stage", "layouts"] => Json(json!([{"id": id("layout-1", "Words and next")}, {"id": id("layout-2", "Preacher")}])).into_response(),
        ["stage", "layout_map"] => Json(json!([{"screen": id("stage-1", "Stage"), "layout": id(&p.layout, "")}])).into_response(),
        ["stage", "screen", "stage-1", "layout", l] => {
            p.layout = l.to_string();
            ok
        }
        ["video_inputs"] => Json(json!([{"id": id("input-1", "Camera")}])).into_response(),
        ["messages"] => Json(json!([{"id": id("message-1", "Kids call"), "message": "Parent of {Number}, please come to Kids", "tokens": [{"name": "Number", "text": {"text": ""}}]}])).into_response(),
        ["message", "message-1", "clear"] => {
            p.message = None;
            ok
        }
        ["presentation", deck, "thumbnail", at] => format!("jpeg of {deck} {at}").into_response(),
        ["stage", "message"] => Json(Value::String(p.stage.clone())).into_response(),
        ["status", "audience_screens"] => Json(json!(true)).into_response(),
        ["status", "layers"] => Json(json!({"slide": p.slide.is_some()})).into_response(),
        ["clear", "layer", "slide"] => {
            p.slide = None;
            ok
        }
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}
async fn put(State(s): State<Shared>, Path(path): Path<String>, Json(body): Json<Value>) -> StatusCode {
    let mut p = s.lock().unwrap();
    p.got.push(format!("PUT {path}"));
    match path.as_str() {
        "stage/message" => p.stage = body.as_str().unwrap_or_default().into(),
        "timer/timer-1" => p.timer.0 = body["countdown"]["duration"].as_i64().unwrap_or(0),
        _ => return StatusCode::NOT_FOUND,
    }
    StatusCode::NO_CONTENT
}
async fn delete(State(s): State<Shared>, Path(path): Path<String>) -> StatusCode {
    if path == "stage/message" {
        s.lock().unwrap().stage.clear();
    }
    StatusCode::NO_CONTENT
}

pub async fn start(port: u16) -> std::io::Result<(Shared, std::net::SocketAddr)> {
    let state: Shared = Arc::new(Mutex::new(Pro { entry: 0, slide: None, timer: (300, "stopped"), stage: String::new(), look: "Everywhere".into(), prop: false, layout: "layout-1".into(), message: None, got: vec![] }));
    let app = Router::new()
        .route("/version", get(|| async { Json(json!({"name": "Pretend", "platform": "mac", "host_description": "ProPresenter (pretend)", "api_version": "v1"})) }))
        .route("/v1/{*path}", get(any).put(put).delete(delete).post(post))
        .with_state(state.clone());
    let l = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
    let at = l.local_addr()?;
    tokio::spawn(async move { axum::serve(l, app).await });
    Ok((state, at))
}

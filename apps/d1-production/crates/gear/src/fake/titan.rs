//! A pretend Titan: eight looks, one on at a time per press.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde_json::json;

pub type Shared = Arc<Mutex<Vec<(i64, &'static str, bool)>>>;

pub async fn start(port: u16) -> std::io::Result<(Shared, std::net::SocketAddr)> {
    let looks = ["Worship 1", "Worship 2", "Host", "Prayer", "Video dark", "Sermon", "House full", "BSL light"];
    let state: Shared = Arc::new(Mutex::new(looks.iter().enumerate().map(|(i, n)| (1700 + i as i64, *n, i == 6)).collect()));
    async fn read(State(s): State<Shared>, Path(p): Path<String>) -> Response {
        match p.as_str() {
            "get/System/SoftwareVersion" => "\"19.2\"".into_response(),
            "get/Show/ShowName" => "\"Sunday (pretend)\"".into_response(),
            "handles/Playbacks" => Json(s.lock().unwrap().iter().enumerate().map(|(i, (id, name, on))| json!({"handleLocation": {"group": "Playbacks", "index": i, "page": 0}, "properties": [], "titanId": id, "type": "cueHandle", "Active": on, "Legend": name})).collect::<Vec<_>>()).into_response(),
            _ => (StatusCode::BAD_REQUEST, "Unknown request").into_response(),
        }
    }
    async fn script(State(s): State<Shared>, Path(what): Path<String>, Query(q): Query<HashMap<String, String>>) -> Response {
        let id: i64 = q.get("titanId").and_then(|i| i.parse().ok()).unwrap_or(0);
        let mut s = s.lock().unwrap();
        let Some(l) = s.iter_mut().find(|l| l.0 == id) else { return (StatusCode::BAD_REQUEST, "No such handle").into_response() };
        match what.as_str() {
            "FirePlaybackAtLevel" => l.2 = true,
            "KillPlayback" => l.2 = false,
            _ => return (StatusCode::BAD_REQUEST, "No such script").into_response(),
        }
        StatusCode::OK.into_response()
    }
    let app = Router::new().route("/titan/script/Playbacks/{what}", get(script)).route("/titan/{*path}", get(read)).with_state(state.clone());
    let l = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
    let at = l.local_addr()?;
    tokio::spawn(async move { axum::serve(l, app).await });
    Ok((state, at))
}

//! A pretend OBS, with a password.

use std::sync::{Arc, Mutex};
use std::time::Instant;

use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use tokio_tungstenite::tungstenite::protocol::{frame::coding::CloseCode, CloseFrame};
use tokio_tungstenite::tungstenite::Message;

use crate::obs::proof;

#[derive(Default)]
pub struct Obs {
    pub live: Option<Instant>,
    pub recording: Option<Instant>,
}

pub async fn start(port: u16, password: &'static str) -> std::io::Result<(Arc<Mutex<Obs>>, std::net::SocketAddr)> {
    let state = Arc::new(Mutex::new(Obs::default()));
    let l = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
    let at = l.local_addr()?;
    let shared = state.clone();
    tokio::spawn(async move {
        while let Ok((tcp, _)) = l.accept().await {
            let state = shared.clone();
            tokio::spawn(async move {
                let Ok(mut ws) = tokio_tungstenite::accept_async(tcp).await else { return };
                let _ = ws.send(Message::text(json!({"op": 0, "d": {"rpcVersion": 1, "authentication": {"challenge": "c2hhbGxlbmdl", "salt": "c2FsdA=="}}}).to_string())).await;
                while let Some(Ok(m)) = ws.next().await {
                    let Ok(v) = serde_json::from_str::<Value>(m.to_text().unwrap_or_default()) else { continue };
                    let d = &v["d"];
                    if v["op"] == 1 {
                        if d["authentication"] != proof(password, "c2FsdA==", "c2hhbGxlbmdl").as_str() {
                            let _ = ws.close(Some(CloseFrame { code: CloseCode::from(4009), reason: "Authentication failed.".into() })).await;
                            return;
                        }
                        let _ = ws.send(Message::text(json!({"op": 2, "d": {"negotiatedRpcVersion": 1}}).to_string())).await;
                        continue;
                    }
                    let kind = d["requestType"].as_str().unwrap_or_default();
                    let (ok, data) = {
                        let mut s = state.lock().unwrap();
                        let run = |t: Option<Instant>| t.map_or(0, |t| t.elapsed().as_millis() as u64);
                        match kind {
                            "GetStreamStatus" => (true, json!({"outputActive": s.live.is_some(), "outputReconnecting": false, "outputDuration": run(s.live), "outputBytes": run(s.live) * 750, "outputSkippedFrames": 0, "outputTotalFrames": run(s.live) / 40})),
                            "GetRecordStatus" => (true, json!({"outputActive": s.recording.is_some(), "outputDuration": run(s.recording)})),
                            "GetStats" => (true, json!({"availableDiskSpace": 421_888.0, "cpuUsage": 12.4})),
                            "StartStream" if s.live.is_none() => { s.live = Some(Instant::now()); (true, Value::Null) }
                            "StopStream" if s.live.is_some() => { s.live = None; (true, Value::Null) }
                            "StartRecord" if s.recording.is_none() => { s.recording = Some(Instant::now()); (true, Value::Null) }
                            "StopRecord" if s.recording.is_some() => { s.recording = None; (true, Value::Null) }
                            _ => (false, Value::Null),
                        }
                    };
                    let _ = ws.send(Message::text(json!({"op": 7, "d": {"requestType": kind, "requestId": d["requestId"], "requestStatus": {"result": ok, "code": if ok { 100 } else { 501 }, "comment": if ok { "" } else { "It is already like that." }}, "responseData": data}}).to_string())).await;
                }
            });
        }
    });
    Ok((state, at))
}

//! OBS, through obs-websocket 5 (Tools > WebSocket Server Settings). OBS
//! streams and records; the ATEM does the switching.

use std::collections::HashMap;
use std::time::{Duration, Instant};

use base64::prelude::{Engine, BASE64_STANDARD};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tokio::sync::oneshot;
use tokio::time::{interval, sleep, timeout};
use tokio_tungstenite::tungstenite::Message;

use crate::{address, open, Answer, Connection, Line};

pub const PORT: u16 = 4455;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Stream {
    pub live: bool,
    pub reconnecting: bool,
    pub live_seconds: u64,
    pub kbps: u32,
    /// Share of frames lost since it started, 0 to 100.
    pub lost: f32,
    pub recording: bool,
    pub record_seconds: u64,
    pub disk_gb: u32,
    pub cpu: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "obs", rename_all = "snake_case")]
pub enum Act {
    StartStream,
    EndStream,
    StartRecording,
    StopRecording,
}

pub type Obs = Connection<Stream, Act>;

pub fn connect(host: &str, password: &str) -> Obs {
    let (to, password) = (address(host, PORT), password.to_string());
    open(move |line| run(to, password, line))
}

pub(crate) fn proof(password: &str, salt: &str, challenge: &str) -> String {
    let b64 = |s: String| BASE64_STANDARD.encode(Sha256::digest(s.as_bytes()));
    b64(b64(format!("{password}{salt}")) + challenge)
}

async fn run(to: String, password: String, mut line: Line<Stream, Act>) {
    loop {
        let why = session(&to, &password, &mut line).await.err().unwrap_or_default();
        line.lost(why);
        while let Ok((_, answer)) = line.asks.try_recv() {
            let _ = answer.send(Err("OBS isn't answering.".into()));
        }
        sleep(Duration::from_secs(1)).await;
    }
}

async fn session(to: &str, password: &str, line: &mut Line<Stream, Act>) -> Answer {
    let quiet = || "OBS isn't answering. Check it is open and its WebSocket server is on.".to_string();
    let (ws, _) = timeout(Duration::from_secs(3), tokio_tungstenite::connect_async(format!("ws://{to}"))).await.map_err(|_| quiet())?.map_err(|_| quiet())?;
    let (mut out, mut inn) = ws.split();
    let mut now = Stream::default();
    let mut in_ = false;
    let mut heard = Instant::now();
    let mut waiting: HashMap<String, oneshot::Sender<Answer>> = HashMap::new();
    let mut bytes: Option<(Instant, u64)> = None;
    let mut n = 0u64;
    let mut tick = interval(Duration::from_millis(1000));
    let ask = |id: &str, kind: &str| Message::text(json!({"op": 6, "d": {"requestType": kind, "requestId": id}}).to_string());
    loop {
        tokio::select! {
            m = inn.next() => {
                let m = m.ok_or_else(quiet)?.map_err(|_| quiet())?;
                if let Message::Close(Some(c)) = &m {
                    if u16::from(c.code) == 4009 { return Err("OBS refused the password.".into()) }
                }
                let Ok(v) = serde_json::from_str::<Value>(m.to_text().unwrap_or_default()) else { continue };
                heard = Instant::now();
                let d = &v["d"];
                match v["op"].as_u64() {
                    Some(0) => {
                        let mut id = json!({"rpcVersion": 1, "eventSubscriptions": 64});
                        if let (Some(c), Some(salt)) = (d["authentication"]["challenge"].as_str(), d["authentication"]["salt"].as_str()) {
                            id["authentication"] = proof(password, salt, c).into();
                        }
                        out.send(Message::text(json!({"op": 1, "d": id}).to_string())).await.map_err(|_| quiet())?;
                    }
                    Some(2) => { in_ = true; tick.reset_immediately(); }
                    // Somebody pressed it in OBS: ask again at once.
                    Some(5) => tick.reset_immediately(),
                    Some(7) => {
                        let ok = d["requestStatus"]["result"].as_bool().unwrap_or(false);
                        let id = d["requestId"].as_str().unwrap_or_default();
                        if let Some(a) = waiting.remove(id) {
                            let _ = a.send(if ok { Ok(()) } else { Err(format!("OBS said no. {}", d["requestStatus"]["comment"].as_str().unwrap_or_default()).trim().to_string()) });
                            tick.reset_immediately();
                            continue;
                        }
                        let r = &d["responseData"];
                        let num = |k: &str| r[k].as_f64().unwrap_or(0.0);
                        match d["requestType"].as_str() {
                            Some("GetStreamStatus") => {
                                now.live = r["outputActive"].as_bool().unwrap_or(false);
                                now.reconnecting = r["outputReconnecting"].as_bool().unwrap_or(false);
                                now.live_seconds = (num("outputDuration") / 1000.0) as u64;
                                now.lost = if num("outputTotalFrames") > 0.0 { (num("outputSkippedFrames") / num("outputTotalFrames") * 1000.0).round() as f32 / 10.0 } else { 0.0 };
                                let total = num("outputBytes") as u64;
                                if let Some((t, was)) = bytes {
                                    let s = t.elapsed().as_secs_f64();
                                    if s > 0.5 { now.kbps = (total.saturating_sub(was) as f64 * 8.0 / 1000.0 / s) as u32; bytes = Some((Instant::now(), total)) }
                                } else { bytes = Some((Instant::now(), total)) }
                                if !now.live { now.kbps = 0; bytes = None }
                            }
                            Some("GetRecordStatus") => {
                                now.recording = r["outputActive"].as_bool().unwrap_or(false);
                                now.record_seconds = (num("outputDuration") / 1000.0) as u64;
                            }
                            Some("GetStats") => {
                                now.disk_gb = (num("availableDiskSpace") / 1024.0) as u32;
                                now.cpu = num("cpuUsage").round() as u32;
                                line.heard(&now);
                            }
                            _ => {}
                        }
                    }
                    _ => {}
                }
            }
            Some((act, answer)) = line.asks.recv() => {
                if !in_ { let _ = answer.send(Err("OBS isn't ready yet.".into())); continue }
                n += 1;
                let id = format!("do-{n}");
                let kind = match act { Act::StartStream => "StartStream", Act::EndStream => "StopStream", Act::StartRecording => "StartRecord", Act::StopRecording => "StopRecord" };
                out.send(ask(&id, kind)).await.map_err(|_| quiet())?;
                waiting.insert(id, answer);
            }
            _ = tick.tick() => {
                if heard.elapsed() > Duration::from_secs(4) { return Err(quiet()) }
                if in_ {
                    for kind in ["GetStreamStatus", "GetRecordStatus", "GetStats"] {
                        out.send(ask("look", kind)).await.map_err(|_| quiet())?;
                    }
                }
            }
        }
    }
}

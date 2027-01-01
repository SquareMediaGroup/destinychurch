//! Development only, never shipped: runs one computer without the app, so its
//! window can be opened in a browser. Start one per pretend computer:
//!
//!   cargo run --example bridge -- "Lead Mac" 47810 5001 [plan.json]
//!   npm run dev   then open http://localhost:1440/?bridge=5001
//!
//! plan.json is a `Plan` (see model.rs), for working without ChurchSuite.

use std::sync::{Arc, Mutex};

use d1p_engine::churchsuite::Keys;
use d1p_engine::desk::{ask, Ask};
use d1p_engine::node::{Config, Node, Vault, BEACON_PORT};
use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use tokio_tungstenite::tungstenite::Message;

#[derive(Default)]
struct Memory(Mutex<Option<Keys>>);
impl Vault for Memory {
    fn read(&self) -> Option<Keys> {
        self.0.lock().unwrap().clone()
    }
    fn write(&self, k: Option<&Keys>) -> Result<(), String> {
        *self.0.lock().unwrap() = k.cloned();
        Ok(())
    }
}

#[tokio::main]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let (computer, port, bridge) = (args[0].clone(), args[1].parse().unwrap(), args[2].parse::<u16>().unwrap());
    let node = Node::new(Config {
        dir: std::env::temp_dir().join(format!("d1p-bridge-{bridge}")),
        computer,
        port,
        beacon_port: Some(BEACON_PORT),
        assets: Arc::new(|p| {
            let kind = match p.rsplit('.').next()? {
                "html" => "text/html; charset=utf-8",
                "js" => "text/javascript",
                "css" => "text/css",
                "woff2" => "font/woff2",
                _ => "application/octet-stream",
            };
            Some((kind.into(), std::fs::read(format!("dist/{p}")).ok()?))
        }),
        vault: Arc::new(Memory::default()),
    });
    tokio::spawn(node.clone().run());
    if let Some(file) = args.get(3) {
        node.start_booth().ok();
        node.take_plan(serde_json::from_slice(&std::fs::read(file).unwrap()).unwrap()).unwrap();
    }
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", bridge)).await.unwrap();
    println!("bridge on {bridge}");
    while let Ok((tcp, _)) = listener.accept().await {
        let node = node.clone();
        tokio::spawn(async move {
            let Ok(ws) = tokio_tungstenite::accept_async(tcp).await else { return };
            let (mut out, mut inn) = ws.split();
            let mut changes = node.changes();
            if out.send(Message::text(json!({ "view": node.view() }).to_string())).await.is_err() { return }
            loop {
                tokio::select! {
                    _ = changes.changed() => if out.send(Message::text(json!({ "view": node.view() }).to_string())).await.is_err() { return },
                    m = inn.next() => {
                        let Some(Ok(m)) = m else { return };
                        let Ok(v) = serde_json::from_str::<Value>(m.to_text().unwrap_or_default()) else { continue };
                        if let Some(p) = v.get("picture") {
                            let got = if let Some(s) = p["source"].as_str() { node.camera_picture(s).await.map(|p| p.as_ref().clone()) } else { node.slide_picture(p["deck"].as_str().unwrap_or_default(), p["at"].as_u64().unwrap_or(0) as usize).await };
                            let got = got.map(|b| base64::Engine::encode(&base64::engine::general_purpose::STANDARD, b));
                            if out.send(Message::text(json!({ "id": v["id"], "error": got.as_ref().err(), "data": got.as_ref().ok() }).to_string())).await.is_err() { return }
                            continue;
                        }
                        let answer = match serde_json::from_value::<Ask>(v["ask"].clone()) {
                            Ok(a) => ask(&node, a).await.err(),
                            Err(e) => Some(e.to_string()),
                        };
                        if out.send(Message::text(json!({ "id": v["id"], "error": answer }).to_string())).await.is_err() { return }
                    }
                }
            }
        });
    }
}

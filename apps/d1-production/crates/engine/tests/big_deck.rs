//! A whole sermon of wordy slides must not knock a computer out of the booth.

mod common;

use std::time::Duration;

use axum::{extract::OriginalUri, response::IntoResponse, Json, Router};
use common::*;
use d1p_engine::{booth::Command, gear::*, model::*};
use serde_json::{json, Value};

// A ProPresenter with `n` slides of `len` letters, and a timer that counts.
async fn pro(n: usize, len: usize) -> String {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = l.local_addr().unwrap().to_string();
    let t0 = std::time::Instant::now();
    let app = Router::new().fallback(move |OriginalUri(u): OriginalUri| async move {
        let r: Value = match u.path() {
            "/v1/presentation/slide_index" => json!({"presentation_index": {"index": 1, "presentation_id": {"uuid": "d"}}}),
            "/v1/presentation/active" => json!({"presentation": {"id": {"name": "Sermon"}, "groups": [{"name": "", "slides": (0..n).map(|_| json!({"text": "x".repeat(len), "enabled": true})).collect::<Vec<_>>()}]}}),
            "/v1/timers/current" => json!([{"id": {"uuid": "t", "name": "Talk"}, "time": format!("{}", t0.elapsed().as_secs()), "state": "running"}]),
            "/v1/status/layers" => json!({"slide": true}),
            "/v1/playlist/active" => json!({"presentation": {"playlist": {"uuid": "p", "name": "Sunday"}}}),
            "/v1/playlist/p" => json!({"items": (0..30).map(|i| json!({"id": {"uuid": format!("0b6f6bd2-0000-0000-0000-0000000000{i:02}"), "name": format!("Entry number {i}")}, "type": "presentation", "presentation_info": {"presentation_uuid": "0b6f6bd2-0000-0000-0000-000000000000"}})).collect::<Vec<_>>()}),
            _ => Value::Null,
        };
        Json(r).into_response()
    });
    tokio::spawn(async move { axum::serve(l, app).await });
    at
}
#[tokio::test(flavor = "multi_thread")]
async fn a_very_big_deck_keeps_the_computer_in_the_booth() {
    let pr = pro(600, 900).await;
    let p1 = port();
    let (lead, _a) = open("Lead", p1, folder());
    let (screen, _b) = open("Screen", port(), folder());
    lead.start_booth().unwrap(); lead.take_plan(plan()).unwrap();
    until("l", || std::net::TcpStream::connect(("127.0.0.1", p1)).is_ok()).await;
    pair(&lead, &screen, p1, Station::Screen).await;
    lead.act(Command::Control { system: System::Slides, on: true }).await.unwrap();
    screen.set_gear(GearSetup { slides: pr, ..Default::default() }).unwrap();
    until("read", || screen.view().gear.slides.is_some_and(|r| r.up && r.data.slides.len() == 600)).await;
    let (mut down, mut flips, mut was) = (0, 0, true);
    for _ in 0..200 { tokio::time::sleep(Duration::from_millis(50)).await; let u = screen.view().link.up; if !u { down += 1 } if u != was { flips += 1; was = u } }
    assert_eq!((down, lead.view().gear.slides.is_some()), (0, true), "link down {}% of 10 s, {flips} flips", down / 2);
}

//! Faults a reviewer proved before the first real Sunday. Each of these once failed.

use std::sync::{Arc, Mutex, atomic::{AtomicBool, AtomicU64, Ordering::SeqCst}};
use std::time::Duration;
use axum::{extract::{State, OriginalUri}, response::{IntoResponse, Response}, Json, Router};
use d1p_gear::*;
use serde_json::json;
async fn until(what: &str, f: impl Fn() -> bool) {
    for _ in 0..400 { if f() { return } tokio::time::sleep(Duration::from_millis(25)).await }
    panic!("never happened: {what}");
}
async fn nap(ms: u64) { tokio::time::sleep(Duration::from_millis(ms)).await }

#[derive(Clone, Default)]
struct Stub { hang: Arc<AtomicBool>, slow: Arc<AtomicU64>, got: Arc<Mutex<Vec<String>>> }
async fn stub(State(s): State<Stub>, OriginalUri(u): OriginalUri) -> Response {
    let p = u.to_string();
    while s.hang.load(SeqCst) { nap(20).await }
    if p.contains("trigger") || p.contains("script") {
        s.got.lock().unwrap().push(p.clone()); // it does it, then answers
        nap(s.slow.load(SeqCst)).await;
    }
    match p.as_str() {
        "/titan/get/System/SoftwareVersion" => "\"19\"".into_response(),
        "/titan/get/Show/ShowName" => "\"S\"".into_response(),
        x if x.starts_with("/titan/handles") => Json(json!([{"handleLocation":{"group":"Playbacks"},"titanId":1,"type":"cueListHandle","Active":true,"Legend":"Worship"}])).into_response(),
        _ => Json(json!(null)).into_response(),
    }
}
async fn start() -> (Stub, String) {
    let s = Stub::default();
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = l.local_addr().unwrap().to_string();
    let app = Router::new().fallback(stub).with_state(s.clone());
    tokio::spawn(async move { axum::serve(l, app).await });
    (s, at)
}

#[tokio::test(flavor = "multi_thread")]
async fn presses_refused_while_propresenter_hangs_must_not_fire_later() {
    let (s, at) = start().await;
    let p = Arc::new(slides::connect(&at, ""));
    until("up", || p.now().up).await;
    nap(300).await;
    s.hang.store(true, SeqCst);
    nap(400).await;
    let mut all = vec![];
    for _ in 0..6 { let p = p.clone(); all.push(tokio::spawn(async move { p.act(slides::Act::Next).await })); }
    let mut refused = 0;
    for a in all { if a.await.unwrap().is_err() { refused += 1 } }
    assert!(s.got.lock().unwrap().is_empty());
    s.hang.store(false, SeqCst);
    nap(3000).await;
    let late = s.got.lock().unwrap().len();
    assert_eq!(late, 0, "{refused} of 6 were reported failed, yet {late} Next presses reached ProPresenter afterwards");
}
#[tokio::test(flavor = "multi_thread")]
async fn presses_refused_while_titan_hangs_must_not_fire_later() {
    let (s, at) = start().await;
    let p = Arc::new(titan::connect(&at));
    until("up", || p.now().up).await;
    s.hang.store(true, SeqCst);
    nap(900).await;
    let mut all = vec![];
    for _ in 0..6 { let p = p.clone(); all.push(tokio::spawn(async move { p.act(titan::Act::Step { id: 1, back: false }).await })); }
    let mut refused = vec![];
    for a in all { refused.push(a.await.unwrap()) }
    s.hang.store(false, SeqCst);
    nap(4000).await;
    let late = s.got.lock().unwrap().len();
    assert_eq!(late, 0, "{refused:?}");
}
#[tokio::test(flavor = "multi_thread")]
async fn play_on_a_running_list_steps_once() {
    let (s, at) = start().await;
    let t = titan::connect(&at);
    until("up", || t.now().up).await;
    s.slow.store(3300, SeqCst); // does it, answers late
    let r = t.act(titan::Act::Play { id: 1, fade: None }).await;
    nap(3500).await;
    let got = s.got.lock().unwrap().clone();
    assert_eq!(got.len(), 1, "{r:?} {got:?}");
}
#[tokio::test(flavor = "multi_thread")]
async fn slow_release_does_not_snap() {
    let (s, at) = start().await;
    let t = titan::connect(&at);
    until("up", || t.now().up).await;
    s.slow.store(3300, SeqCst);
    let _ = t.act(titan::Act::Release { id: 1, fade: Some(5.0) }).await;
    nap(3000).await;
    let got = s.got.lock().unwrap().clone();
    assert!(!got.iter().any(|g| g.contains("KillPlayback")), "{got:?}");
}
#[tokio::test(flavor = "multi_thread")]
async fn a_cut_the_atem_never_heard_is_not_done() {
    let f = fake::atem::FakeAtem::start(0).await.unwrap();
    let a = atem::connect(&f.address.to_string());
    until("up", || a.now().up).await;
    f.state.lock().unwrap().deaf = true;
    let r = a.act(atem::Act::Show { source: 4, fade_frames: None }).await;
    nap(2500).await;
    f.state.lock().unwrap().deaf = false;
    until("back", || a.now().up).await;
    nap(300).await;
    let live = f.state.lock().unwrap().live;
    assert!(r.is_err() || live == 4, "said {r:?}, but live is still {live}");
}
#[tokio::test(flavor = "multi_thread")]
async fn undo_right_after_a_fade_starts() {
    let f = fake::atem::FakeAtem::start(0).await.unwrap();
    let a = atem::connect(&f.address.to_string());
    until("up", || a.now().up).await;
    a.act(atem::Act::Show { source: 4, fade_frames: Some(50) }).await.unwrap();
    a.act(atem::Act::Show { source: 1, fade_frames: None }).await.unwrap();
    nap(4000).await;
    assert_eq!(f.state.lock().unwrap().live, 1);
}
#[tokio::test(flavor = "multi_thread")]
async fn undo_mid_fade() {
    let f = fake::atem::FakeAtem::start(0).await.unwrap();
    let a = atem::connect(&f.address.to_string());
    until("up", || a.now().up).await;
    a.act(atem::Act::Show { source: 4, fade_frames: Some(100) }).await.unwrap();
    until("fading", || a.now().data.fading.is_some()).await;
    a.act(atem::Act::Show { source: 1, fade_frames: None }).await.unwrap();
    nap(6000).await;
    println!("{:?}", f.state.lock().unwrap().got);
    assert_eq!(f.state.lock().unwrap().live, 1);
}
#[tokio::test(flavor = "multi_thread")]
async fn after_a_scene_the_old_fader_place_is_forgotten() {
    let f = fake::gld::FakeGld::start(0).await.unwrap();
    let g = gld::connect(&f.address.to_string(), 1);
    until("names", || g.now().data.inputs.get(&14).is_some_and(|c| c.name == "Host")).await;
    f.move_fader(14, 101); // -3
    until("hears", || g.now().data.inputs[&14].db == Some(-3.0)).await;
    f.recall(12); // the scene puts Host at -inf; the desk only says "scene 12"
    until("scene", || g.now().data.scene == Some(12)).await;
    let r = g.act(gld::Act::Fader { part: gld::Part::Input, number: 14, db: -2.0 }).await;
    assert!(r.is_err(), "sent an absolute -2 dB from an unknown place; shown {:?}", g.now().data.inputs[&14]);
}
#[tokio::test(flavor = "multi_thread")]
async fn our_own_scene_recall_is_noted() {
    let f = fake::gld::FakeGld::start(0).await.unwrap();
    let g = gld::connect(&f.address.to_string(), 1);
    until("up", || g.now().up).await;
    g.act(gld::Act::Scene { number: 5 }).await.unwrap();
    nap(300).await;
    assert_eq!(g.now().data.scene, Some(5));
}
#[test]
fn one_bad_sample_does_not_deafen_the_meter() {
    let mut l = level::Listener::new(48000.0);
    l.hear(f32::NAN);
    let mut last = None;
    for i in 0..48000 * 30 { if let Some(x) = l.hear((0.5 * (i as f64 * 0.13).sin()) as f32) { last = Some(x) } }
    assert!(last.as_ref().unwrap().raw > -20.0, "{last:?}");
}
#[tokio::test(flavor = "multi_thread")]
async fn hanging_up_mid_move_stops_the_camera() {
    let (got, at) = fake::ptz::start(0).await.unwrap();
    let c = ptz::connect(&at.to_string());
    until("up", || c.now().up).await;
    c.act(ptz::Act::Move { pan: 1.0, tilt: 0.0, zoom: 0.0 }).await.unwrap();
    drop(c);
    nap(1500).await;
    assert!(got.lock().unwrap().iter().any(|m| m[2..4] == [6, 1] && m[6..8] == [3, 3]), "never told to stop");
}

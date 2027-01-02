//! Faults a reviewer proved before the first real Sunday. Each of these once failed.

mod common;
use std::sync::{Arc, Mutex, atomic::{AtomicUsize, Ordering::SeqCst}};
use std::time::{Duration, Instant};
use common::*;
use d1p_engine::{booth::Command, churchsuite::Keys, gear::*, model::*, node::*};
use d1p_gear::{atem, fake, gld, ptz, slides, titan, Reading};
async fn nap(ms: u64) { tokio::time::sleep(Duration::from_millis(ms)).await }
type Up = (Arc<Node>, Arc<Node>, tokio::task::JoinHandle<()>, tokio::task::JoinHandle<()>);
async fn two(st: Station) -> Up {
    let p1 = port();
    let (lead, a) = open("Lead", p1, folder());
    let (other, b) = open("Other", port(), folder());
    lead.start_booth().unwrap();
    lead.take_plan(plan()).unwrap();
    until("listening", || std::net::TcpStream::connect(("127.0.0.1", p1)).is_ok()).await;
    pair(&lead, &other, p1, st).await;
    (lead, other, a, b)
}
async fn allow(n: &Arc<Node>, s: System, go: bool) {
    n.act(Command::Control { system: s, on: true }).await.unwrap();
    if go { n.act(Command::OnGo { system: s, on: true }).await.unwrap() }
}

// Two computers have the same system set up; the clock's copy points at nothing.
#[tokio::test(flavor = "multi_thread")]
async fn a_dead_copy_of_a_system_must_not_hide_the_live_one() {
    let (_pro, at) = fake::slides::start(0).await.unwrap();
    let (lead, screen, _a, _b) = two(Station::Screen).await;
    allow(&lead, System::Slides, true).await;
    screen.set_gear(GearSetup { slides: at.to_string(), ..Default::default() }).unwrap();
    until("seen", || lead.view().gear.slides.is_some_and(|r| r.up)).await;
    lead.set_gear(GearSetup { slides: format!("127.0.0.1:{}", port()), ..Default::default() }).unwrap();
    nap(2500).await;
    let shown = lead.view().gear.slides.unwrap().up;
    let worked = lead.work_gear(GearAct::Slides(slides::Act::Play { entry: "entry-0".into() })).await;
    assert!(shown && worked.is_ok(), "lead>{} shown up: {shown}, work: {worked:?}", lead.view().device > screen.view().device);
}
#[tokio::test(flavor = "multi_thread")]
async fn a_live_camera_never_swings_when_the_atem_is_on_another_computer() {
    let sw = fake::atem::FakeAtem::start(0).await.unwrap();
    let (got, cam) = fake::ptz::start(0).await.unwrap();
    let (lead, cams, _a, _b) = two(Station::Cameras).await;
    allow(&lead, System::Cameras, false).await;
    lead.set_gear(GearSetup { switcher: sw.address.to_string(), ..Default::default() }).unwrap();
    cams.set_gear(GearSetup { cameras: vec![CameraSetup { name: "PTZ left".into(), host: cam.to_string(), input: 1, shots: vec![] }], ..Default::default() }).unwrap();
    until("all up", || { let g = cams.view().gear; g.switcher.is_some_and(|r| r.up && r.data.live == 1) && g.cameras.is_some_and(|c| c[0].reading.up) && cams.view().booth.control.len() == 1 }).await;
    nap(500).await;
    let tally = got.lock().unwrap().iter().any(|m| m[2] == 0x7E);
    let r = cams.work_gear(GearAct::Cameras(0, ptz::Act::Shot { number: 3 })).await;
    assert!(r.is_err() && tally, "live camera told to swing: {r:?}; tally ever lit: {tally}");
}
fn lights_lit(got: &Mutex<Vec<Vec<u8>>>) -> Option<Vec<u8>> { got.lock().unwrap().iter().filter(|m| m[2] == 0x7E).last().cloned() }
#[tokio::test(flavor = "multi_thread")]
async fn a_camera_that_connects_late_still_gets_its_light() {
    let sw = fake::atem::FakeAtem::start(0).await.unwrap();
    let p = port();
    let (lead, _o, _a, _b) = two(Station::Cameras).await;
    allow(&lead, System::Cameras, false).await;
    lead.set_gear(GearSetup { switcher: sw.address.to_string(), cameras: vec![CameraSetup { name: "L".into(), host: format!("127.0.0.1:{p}"), input: 1, shots: vec![] }], ..Default::default() }).unwrap();
    until("atem", || lead.view().gear.switcher.is_some_and(|r| r.up)).await;
    nap(500).await;
    let (got, _) = fake::ptz::start(p).await.unwrap();
    until("cam", || lead.view().gear.cameras.is_some_and(|c| c[0].reading.up)).await;
    nap(1500).await;
    assert!(lights_lit(&got).is_some(), "camera 1 is live, and was never told");
}
#[tokio::test(flavor = "multi_thread")]
async fn lights_go_out_when_control_is_switched_off() {
    let sw = fake::atem::FakeAtem::start(0).await.unwrap();
    let (got, cam) = fake::ptz::start(0).await.unwrap();
    let (lead, _o, _a, _b) = two(Station::Cameras).await;
    lead.set_gear(GearSetup { switcher: sw.address.to_string(), cameras: vec![CameraSetup { name: "L".into(), host: cam.to_string(), input: 1, shots: vec![] }], ..Default::default() }).unwrap();
    until("up", || { let g = lead.view().gear; g.switcher.is_some_and(|r| r.up) && g.cameras.is_some_and(|c| c[0].reading.up) }).await;
    allow(&lead, System::Cameras, false).await;
    until("red", || lights_lit(&got).is_some_and(|m| m[6] == 2)).await;
    lead.act(Command::Control { system: System::Cameras, on: false }).await.unwrap();
    nap(300).await;
    sw.press_panel(4).await;
    nap(800).await;
    assert!(lights_lit(&got).is_some_and(|m| m[6] == 3), "camera 1 is off air but still shows red: {:?}", lights_lit(&got));
}
#[tokio::test(flavor = "multi_thread")]
async fn presses_arrive_in_the_order_they_were_made() {
    let desk = fake::gld::FakeGld::start(0).await.unwrap();
    let (lead, sound, _a, _b) = two(Station::Sound).await;
    allow(&lead, System::Desk, false).await;
    lead.set_gear(GearSetup { desk: desk.address.to_string(), ..Default::default() }).unwrap();
    until("up", || sound.view().gear.desk.is_some_and(|r| r.up) && sound.view().booth.control.len() == 1).await;
    nap(300).await;
    let mut wrong = 0;
    for _ in 0..200 {
        desk.got.lock().unwrap().clear();
        let m = |on| GearAct::Desk(gld::Act::Mute { part: gld::Part::Input, number: 14, on });
        // join polls in order, so both are queued in this order on one socket.
        let (a, b) = tokio::join!(sound.work_gear(m(true)), sound.work_gear(m(false)));
        a.unwrap(); b.unwrap();
        nap(5).await;
        let last = desk.got.lock().unwrap().iter().filter(|m| m[0] == 0x90 && m[2] != 0).last().cloned().unwrap();
        if last[2] != 0x3F { wrong += 1 }
    }
    assert_eq!(wrong, 0, "of 200 mute-then-unmute pairs, {wrong} ended muted");
}
#[derive(Default)]
struct Asking(Mutex<Option<Keys>>);
impl Vault for Asking {
    fn read(&self) -> Option<Keys> { self.0.lock().unwrap().clone() }
    fn write(&self, _: Option<&Keys>) -> Result<(), String> { Ok(()) }
    fn write_stream(&self, _: &str) -> Result<(), String> { std::thread::sleep(Duration::from_secs(5)); Ok(()) } // the Mac asks for permission
}
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn a_keychain_question_does_not_stop_the_booth() {
    let n = Node::new(Config { dir: folder(), computer: "L".into(), port: port(), beacon_port: None, assets: Arc::new(|_| None), vault: Arc::new(Asking::default()) });
    tokio::spawn(n.clone().run());
    n.start_booth().unwrap();
    n.take_plan(plan()).unwrap();
    let m = n.clone();
    std::thread::spawn(move || m.set_gear(GearSetup { stream: "127.0.0.1:1".into(), stream_password: "x".into(), ..Default::default() }));
    nap(200).await;
    let t = Instant::now();
    n.act(Command::Go { from: None }).await.unwrap();
    assert!(t.elapsed() < Duration::from_secs(1), "Go took {:?}", t.elapsed());
}
fn state_with(f: impl FnOnce(&mut GearState)) -> GearState { let mut g = GearState::default(); f(&mut g); g }
#[test]
fn the_exact_name_wins() {
    let mut b = Booth { plan: Some(plan()), ..Default::default() };
    b.control.insert(System::Slides); b.on_go.insert(System::Slides);
    let e = |id: &str, name: &str| slides::Entry { at: 0, id: id.into(), name: name.into(), kind: "presentation".into(), opens: "".into() };
    let g = state_with(|g| g.slides = Some(Reading { up: true, data: slides::Slides { playlist: vec![e("1", "Song one (last year)"), e("2", "Song one")], ..Default::default() }, ..Default::default() }));
    let i = b.plan.as_ref().unwrap().items[1].clone();
    assert_eq!(fires(&b, &g, &i, true)[0].act, GearAct::Slides(slides::Act::Play { entry: "2".into() }));
}
#[test]
fn different_prayers_are_different() { assert!(!same_name("Prayer (Offering)", "Prayer (Healing)")) }
#[test]
fn a_picked_camera_without_words_still_cuts() {
    let mut b = Booth { plan: Some(plan()), ..Default::default() };
    b.control.insert(System::Switcher); b.on_go.insert(System::Switcher);
    b.apply(Command::SetCue { item_id: 2, station: Station::Cameras, cue: Some(Cue { source: Some(3), ..Default::default() }) }, "", true, 0).unwrap();
    let g = state_with(|g| g.switcher = Some(Reading { up: true, data: atem::Switcher { sources: [(3, atem::Source::default())].into(), ..Default::default() }, ..Default::default() }));
    let i = b.plan.as_ref().unwrap().items[1].clone();
    assert_eq!(fires(&b, &g, &i, true).len(), 1);
}
#[test]
fn a_long_fade_does_not_overflow() {
    let mut b = Booth { plan: Some(plan()), ..Default::default() };
    b.control.insert(System::Switcher); b.on_go.insert(System::Switcher);
    b.apply(Command::SetCue { item_id: 2, station: Station::Cameras, cue: Some(Cue { text: "x".into(), source: Some(3), fade: Some(3000), ..Default::default() }) }, "", true, 0).unwrap();
    let g = state_with(|g| g.switcher = Some(Reading { up: true, data: atem::Switcher { sources: [(3, atem::Source::default())].into(), ..Default::default() }, ..Default::default() }));
    fires(&b, &g, &b.plan.as_ref().unwrap().items[1].clone(), true);
}
#[test]
fn the_same_look_twice_running_is_left_alone() {
    let mut b = Booth { plan: Some(plan()), ..Default::default() };
    b.control.insert(System::Lights); b.on_go.insert(System::Lights);
    for id in [1, 2] { b.apply(Command::SetCue { item_id: id, station: Station::Lights, cue: Some(Cue { text: "Worship".into(), ..Default::default() }) }, "", true, 0).unwrap(); }
    let g = state_with(|g| g.lights = Some(Reading { up: true, data: titan::Lights { looks: vec![titan::Look { id: 1, name: "Worship".into(), on: true, kind: "list".into() }], ..Default::default() }, ..Default::default() }));
    let f = fires(&b, &g, &b.plan.as_ref().unwrap().items[1].clone(), false);
    assert!(f.is_empty(), "Go and Undo both press Play on a running list, which is its next step: {f:?}");
}
// A computer that freezes (asleep, beachball) and wakes.
#[test]
fn a_frozen_computer_does_not_act_on_old_orders_when_it_wakes() {
    let rt = tokio::runtime::Builder::new_multi_thread().enable_all().build().unwrap();
    let (got, at) = rt.block_on(async { fake::slides::start(0).await.unwrap() });
    let p1 = port();
    let (lead, _l) = rt.block_on(async { let x = open("Lead", p1, folder()); x.0.start_booth().unwrap(); x.0.take_plan(plan()).unwrap(); until("l", || std::net::TcpStream::connect(("127.0.0.1", p1)).is_ok()).await; x });
    let (tx, rx) = std::sync::mpsc::channel();
    let freeze = Arc::new(AtomicUsize::new(0));
    let fz = freeze.clone();
    std::thread::spawn(move || {
        let own = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        own.block_on(async move {
            let (n, _t) = open("Screen", port(), folder());
            tx.send(n).unwrap();
            loop { nap(5).await; let ms = fz.swap(0, SeqCst); if ms > 0 { std::thread::sleep(Duration::from_millis(ms as u64)) } }
        });
    });
    let screen = rx.recv().unwrap();
    rt.block_on(async {
        pair(&lead, &screen, p1, Station::Screen).await;
        allow(&lead, System::Slides, false).await;
        screen.set_gear(GearSetup { slides: at.to_string(), ..Default::default() }).unwrap();
        until("up", || lead.view().gear.slides.is_some_and(|r| r.up) && screen.view().booth.control.len() == 1).await;
        nap(500).await;
        freeze.store(12_000, SeqCst);
        nap(300).await;
        let r = lead.work_gear(GearAct::Slides(slides::Act::Play { entry: "entry-1".into() })).await;
        assert!(r.is_err(), "told it failed");
        assert!(!got.lock().unwrap().got.iter().any(|g| g.contains("trigger")));
        nap(12_000).await;
        let late: Vec<_> = got.lock().unwrap().got.iter().filter(|g| g.contains("trigger")).cloned().collect();
        assert!(late.is_empty(), "{r:?}, then over 7 s later: {late:?}");
    });
}
#[tokio::test(flavor = "multi_thread")]
async fn quick_undo_puts_the_lights_back() {
    let (looks, at) = fake::titan::start(0).await.unwrap();
    let mut bad = vec![];
    let (lead, lights, _a, _b) = two(Station::Lights).await;
    allow(&lead, System::Lights, true).await;
    lights.set_gear(GearSetup { lights: at.to_string(), ..Default::default() }).unwrap();
    until("up", || lead.view().gear.lights.is_some_and(|r| r.up) && lights.view().booth.control.len() == 1).await;
    for (id, l) in [(1, "Host"), (2, "Worship 1")] { lead.act(Command::SetCue { item_id: id, station: Station::Lights, cue: Some(Cue { text: l.into(), ..Default::default() }) }).await.unwrap(); }
    lead.act(Command::Go { from: None }).await.unwrap();
    nap(2200).await;
    for wait in [0, 50, 100, 300] {
        lead.act(Command::Go { from: Some(1) }).await.unwrap();
        nap(wait).await;
        lead.act(Command::UndoGo).await.unwrap();
        nap(1500).await;
        let l = looks.lock().unwrap();
        if l[0].2 || !l[2].2 { bad.push((wait, l[0].2, l[2].2)) }
    }
    assert!(bad.is_empty(), "(undo after ms, Worship on, Host on): {bad:?}");
}

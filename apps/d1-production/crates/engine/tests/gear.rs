//! Two computers, each with its own pretend gear, run as one booth.

mod common;

use std::time::Duration;

use common::*;
use d1p_engine::booth::Command;
use d1p_engine::gear::*;
use d1p_engine::model::*;
use d1p_gear::{atem, fake, gld, slides, titan};

#[test]
fn names_match_the_way_people_write_them() {
    for (plan, other) in [("Carol: O Holy Night (Someone) - F", "O Holy Night"), ("Item: The King (A. Writer) - C", "The King"), ("Church News", "church news"), ("Way Maker - E", "Way Maker (Live)")] {
        assert!(same_name(plan, other), "{plan} / {other}");
    }
    for (plan, other) in [("Luke 2:1-7", "1-7"), ("Welcome", "Welcome home"), ("", ""), ("(Instrumental)", ""), ("Prayer (Offering)", "Prayer (Healing)")] {
        assert!(!same_name(plan, other), "{plan} / {other}");
    }
}

#[test]
fn a_camera_on_the_stream_never_swings() {
    use d1p_gear::ptz::Act;
    assert!(on_stream_rule(Act::Shot { number: 1 }, Some(true)).is_err());
    assert!(on_stream_rule(Act::Home, Some(true)).is_err());
    assert!(on_stream_rule(Act::Shot { number: 1 }, Some(false)).is_ok());
    assert!(on_stream_rule(Act::Shot { number: 1 }, None).is_err(), "not when nobody can tell");
    let Ok(Act::Move { pan, .. }) = on_stream_rule(Act::Move { pan: 1.0, tilt: 0.0, zoom: 0.0 }, Some(true)) else { panic!() };
    assert!(pan < 0.2);
}

#[tokio::test(flavor = "multi_thread")]
async fn one_go_works_everyones_gear() {
    let (pro, pro_at) = fake::slides::start(0).await.unwrap();
    let atem_ = fake::atem::FakeAtem::start(0).await.unwrap();
    let (looks, titan_at) = fake::titan::start(0).await.unwrap();
    let desk = fake::gld::FakeGld::start(0).await.unwrap();
    let (p1, p2, p3) = (port(), port(), port());
    let (lead, _l) = open("Lead", p1, folder());
    let (screen, s_task) = open("Screen", p2, folder());
    let (lights, _i) = open("Lights", p3, folder());
    lead.start_booth().unwrap();
    lead.take_plan(plan()).unwrap();
    until("listening", || std::net::TcpStream::connect(("127.0.0.1", p1)).is_ok()).await;
    pair(&lead, &screen, p1, Station::Screen).await;
    pair(&lead, &lights, p1, Station::Lights).await;

    // ProPresenter and the ATEM are on Screen's computer, Titan on Lights',
    // and the desk on the Tech Lead's.
    screen.set_gear(GearSetup { slides: pro_at.to_string(), switcher: atem_.address.to_string(), ..Default::default() }).unwrap();
    lights.set_gear(GearSetup { lights: titan_at.to_string(), ..Default::default() }).unwrap();
    lead.set_gear(GearSetup { desk: desk.address.to_string(), ..Default::default() }).unwrap();
    let all = |v: d1p_engine::node::View| v.gear.slides.is_some_and(|r| r.up && !r.data.playlist.is_empty()) && v.gear.switcher.is_some_and(|r| r.up) && v.gear.lights.is_some_and(|r| r.up) && v.gear.desk.is_some_and(|r| r.up);
    until("everyone sees all of it", || all(lead.view()) && all(lights.view()) && all(screen.view())).await;

    // Everything starts as watch only, and Go touches nothing.
    let cut = GearAct::Switcher(atem::Act::Cut);
    assert!(lead.work_gear(cut.clone()).await.unwrap_err().contains("watch only"));
    assert!(lead.act(Command::OnGo { system: System::Slides, on: true }).await.is_err(), "allow control first");
    let cue = |text: &str, source, fade| Some(Cue { text: text.into(), source, fade, ..Default::default() });
    lead.act(Command::SetCue { item_id: 2, station: Station::Cameras, cue: cue("Singer", Some(3), None) }).await.unwrap();
    lead.act(Command::SetCue { item_id: 2, station: Station::Lights, cue: cue("worship 1", None, Some(3)) }).await.unwrap();
    lead.act(Command::SetCue { item_id: 1, station: Station::Lights, cue: cue("Host", None, None) }).await.unwrap();
    lead.act(Command::Go { from: None }).await.unwrap();
    tokio::time::sleep(Duration::from_millis(400)).await;
    assert!(pro.lock().unwrap().got.is_empty() || !pro.lock().unwrap().got.iter().any(|g| g.contains("trigger")));
    assert!(lead.view().booth.fired.is_empty());

    for system in [System::Slides, System::Switcher, System::Lights, System::Desk] {
        lead.act(Command::Control { system, on: true }).await.unwrap();
    }
    for system in [System::Slides, System::Switcher, System::Lights] {
        lead.act(Command::OnGo { system, on: true }).await.unwrap();
    }
    until("allowed everywhere", || screen.view().booth.control.len() == 4 && lights.view().booth.control.len() == 4).await;

    // Each from where the person sits, wherever the gear is.
    lead.work_gear(GearAct::Slides(slides::Act::StageMessage { text: "5 minutes".into() })).await.unwrap();
    assert_eq!(pro.lock().unwrap().stage, "5 minutes");
    assert!(lights.work_gear(cut.clone()).await.unwrap_err().contains("another station"));
    lights.work_gear(GearAct::Lights(titan::Act::Play { id: 1702, fade: None })).await.unwrap(); // Host
    lights.work_gear(GearAct::Lights(titan::Act::Play { id: 1707, fade: None })).await.unwrap(); // BSL light, in no cue
    assert!(screen.work_gear(GearAct::Desk(gld::Act::Scene { number: 2 })).await.is_err());
    // Sound's desk is set up on the Tech Lead's computer.
    lights.set_me(Some(Station::Sound), "Bea").unwrap();
    until("moved", || lead.view().booth.devices.iter().any(|d| d.station == Some(Station::Sound))).await;
    lights.work_gear(GearAct::Desk(gld::Act::Mute { part: gld::Part::Input, number: 14, on: true })).await.unwrap();
    until("muted", || desk.got.lock().unwrap().contains(&vec![0x90, 0x2D, 0x7F])).await;

    until("the lock", || lead.view().booth.go_locked_until < d1p_gear::now_ms()).await;
    lead.act(Command::Go { from: Some(1) }).await.unwrap();
    until("song open", || pro.lock().unwrap().entry == 0 && pro.lock().unwrap().slide == Some(0)).await;
    until("camera 3", || atem_.state.lock().unwrap().live == 3).await;
    until("looks", || { let l = looks.lock().unwrap(); l[0].2 && !l[2].2 }).await;
    assert!(looks.lock().unwrap()[7].2, "the BSL light was nobody's cue, so it stays");
    until("all reported done", || { let f = lead.view().booth.fired; f.len() == 4 && f.iter().all(|f| f.state == FiredState::Done) }).await;

    // Undo puts back the cameras and lights, but not the words.
    pro.lock().unwrap().slide = Some(3);
    lead.act(Command::UndoGo).await.unwrap();
    until("host look back", || looks.lock().unwrap()[2].2).await;
    assert_eq!(pro.lock().unwrap().slide, Some(3));

    // Screen's computer goes: its gear goes with it, and Go says so plainly.
    s_task.abort();
    until("gone", || lead.view().gear.slides.is_none()).await;
    assert!(lead.view().gear.lights.is_some());
    until("the lock", || lead.view().booth.go_locked_until < d1p_gear::now_ms()).await;
    lead.act(Command::Go { from: Some(1) }).await.unwrap();
    assert_eq!(lead.view().booth.at.item_id, Some(2), "the service goes on");
    until("lights still go", || lead.view().booth.fired.iter().any(|f| f.system == System::Lights && f.state == FiredState::Done)).await;
}

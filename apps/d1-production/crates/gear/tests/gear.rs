//! Each connection against its pretend gear, over real sockets.

use std::time::Duration;

use d1p_gear::*;

async fn until(what: &str, f: impl Fn() -> bool) {
    for _ in 0..200 {
        if f() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    panic!("never happened: {what}");
}

#[tokio::test(flavor = "multi_thread")]
async fn the_atem() {
    let fake = fake::atem::FakeAtem::start(0).await.unwrap();
    let a = atem::connect(&fake.address.to_string());
    until("connects", || a.now().up).await;
    let s = a.now().data;
    assert_eq!((s.live, s.next, s.sources[&4].name.as_str(), s.macros[&0].as_str()), (1, 2, "Slides", "Walk-in"));
    assert!(s.model.contains("Television Studio"));

    a.act(atem::Act::Show { source: 4, fade_frames: None }).await.unwrap();
    until("cuts to slides", || a.now().data.live == 4).await;
    assert_eq!(a.now().data.on_air, [4]);
    // Asking for what is already live must not take it off.
    fake.state.lock().unwrap().got.clear();
    a.act(atem::Act::Show { source: 4, fade_frames: None }).await.unwrap();
    tokio::time::sleep(Duration::from_millis(150)).await;
    assert!(fake.state.lock().unwrap().got.is_empty());

    a.act(atem::Act::Show { source: 3, fade_frames: Some(10) }).await.unwrap();
    until("fades", || a.now().data.fading.is_some()).await;
    until("arrives", || a.now().data.live == 3 && a.now().data.fading.is_none()).await;
    a.act(atem::Act::Over { key: 0, on: true }).await.unwrap();
    until("words on", || a.now().data.over[&0]).await;
    assert!(a.act(atem::Act::Next { source: 77 }).await.is_err());
    assert!(a.act(atem::Act::Over { key: 9, on: true }).await.is_err());

    // Somebody uses the panel: we follow.
    fake.press_panel(5).await;
    until("follows the panel", || a.now().data.live == 5).await;

    // It goes quiet: say so, refuse, and come back by itself.
    fake.state.lock().unwrap().deaf = true;
    until("notices", || !a.now().up).await;
    assert!(a.act(atem::Act::Cut).await.is_err());
    fake.state.lock().unwrap().deaf = false;
    until("returns", || a.now().up).await;
    assert_eq!(a.now().data.live, 5, "the refused cut wasn't saved up");
}

#[tokio::test(flavor = "multi_thread")]
async fn propresenter() {
    let (fake, at) = fake::slides::start(0).await.unwrap();
    let p = slides::connect(&at.to_string());
    until("connects", || p.now().up && !p.now().data.playlist.is_empty()).await;
    let d = p.now().data;
    assert_eq!((d.playlist_name.as_str(), d.playlist.len(), d.at, d.timers[0].name.as_str()), ("Sunday", 3, None, "Segment"));
    p.act(slides::Act::Play { entry: "entry-0".into() }).await.unwrap();
    until("song open", || p.now().data.slides.len() == 5 && p.now().data.at == Some(0)).await;
    assert_eq!(p.now().data.slides[2].group, "Chorus");
    p.act(slides::Act::Next).await.unwrap();
    assert_eq!(p.now().data.at, Some(1), "follows at once");
    p.act(slides::Act::Slide { at: 4 }).await.unwrap();
    assert!(p.act(slides::Act::Slide { at: 99 }).await.is_err());
    p.act(slides::Act::Timer { id: "timer-1".into(), seconds: 1500 }).await.unwrap();
    until("timer runs", || p.now().data.timers[0].time == "00:25:00" && p.now().data.timers[0].state == "running").await;
    assert!(p.act(slides::Act::Timer { id: "../clear".into(), seconds: 1 }).await.is_err());
    p.act(slides::Act::StageMessage { text: "Wrap up".into() }).await.unwrap();
    assert_eq!(fake.lock().unwrap().stage, "Wrap up");
    p.act(slides::Act::ClearStage).await.unwrap();
    assert_eq!(fake.lock().unwrap().stage, "");
}

#[tokio::test(flavor = "multi_thread")]
async fn obs() {
    let (fake, at) = fake::obs::start(0, "secret").await.unwrap();
    let wrong = d1p_gear::obs::connect(&at.to_string(), "nope");
    until("refused", || wrong.now().problem.as_deref() == Some("OBS refused the password.")).await;
    let o = d1p_gear::obs::connect(&at.to_string(), "secret");
    until("connects", || o.now().up && o.now().data.disk_gb == 412).await;
    o.act(d1p_gear::obs::Act::StartStream).await.unwrap();
    until("live", || o.now().data.live).await;
    assert!(o.act(d1p_gear::obs::Act::StartStream).await.unwrap_err().contains("already"));
    until("speed", || o.now().data.kbps > 4000).await;
    fake.lock().unwrap().live = None;
    until("follows OBS", || !o.now().data.live).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn avolites() {
    let (_fake, at) = fake::titan::start(0).await.unwrap();
    let t = titan::connect(&at.to_string());
    until("connects", || t.now().up).await;
    let d = t.now().data;
    assert_eq!((d.version.as_str(), d.looks.len(), d.looks[0].name.as_str()), ("19.2", 8, "Worship 1"));
    t.act(titan::Act::Play { id: 1700 }).await.unwrap();
    assert!(t.now().data.looks[0].on);
    t.act(titan::Act::Release { id: 1700 }).await.unwrap();
    assert!(!t.now().data.looks[0].on);
    assert!(t.act(titan::Act::Play { id: 5 }).await.is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn the_desk() {
    let fake = fake::gld::FakeGld::start(0).await.unwrap();
    let g = gld::connect(&fake.address.to_string(), 1);
    until("names", || g.now().data.inputs.get(&20).is_some_and(|c| c.name == "Click")).await;
    let ch = |n: u8| g.now().data.inputs[&n].clone();
    assert_eq!((ch(14).name.as_str(), ch(14).muted, ch(14).db), ("Host", None, None), "not known until it moves");
    fake.press_mute(14, true);
    fake.move_fader(14, 0x7F);
    fake.recall(300);
    until("hears the desk", || ch(14).muted == Some(true) && ch(14).db == Some(10.0) && g.now().data.scene == Some(300)).await;
    g.act(gld::Act::Mute { input: 14, on: false }).await.unwrap();
    until("desk told", || fake.got.lock().unwrap().contains(&vec![0x90, 0x2D, 0x3F])).await;
    g.act(gld::Act::Scene { number: 129 }).await.unwrap();
    until("scene told", || fake.got.lock().unwrap().ends_with(&[vec![0xB0, 0, 1], vec![0xC0, 0]])).await;
    assert!(g.act(gld::Act::Mute { input: 99, on: true }).await.is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn a_camera_is_never_left_moving() {
    let (got, at) = fake::ptz::start(0).await.unwrap();
    let c = ptz::connect(&at.to_string());
    until("connects", || c.now().up).await;
    c.act(ptz::Act::Move { pan: 1.0, tilt: 0.0, zoom: 0.0 }).await.unwrap();
    assert!(c.now().data.moving);
    until("stops by itself", || !c.now().data.moving).await;
    assert!(got.lock().unwrap().iter().any(|m| m.as_slice() == [0x81, 0x01, 0x06, 0x01, 24, 1, 2, 3, 0xFF]));
    assert!(got.lock().unwrap().iter().any(|m| m[2..4] == [0x06, 0x01] && m[6..8] == [3, 3]));
    c.act(ptz::Act::Shot { number: 4 }).await.unwrap();
    until("shot sent", || got.lock().unwrap().iter().any(|m| m.as_slice() == [0x81, 0x01, 0x04, 0x3F, 0x02, 4, 0xFF])).await;
    assert!(c.act(ptz::Act::Shot { number: 64 }).await.is_err());
}

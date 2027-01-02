//! Each connection against its pretend gear, over real sockets.

use std::time::Duration;

use d1p_gear::*;

async fn until(what: &str, f: impl Fn() -> bool) {
    for _ in 0..400 {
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

    // The panel was left on a wipe that takes a key along. Ours doesn't.
    assert_eq!((a.now().data.style, a.now().data.takes), (0, 1), "put right before the first cut");
    a.act(atem::Act::FadeOver { key: 0, on: false }).await.unwrap();
    until("words off", || !a.now().data.over[&0]).await;
    a.act(atem::Act::Key { key: 0, on: true }).await.unwrap();
    until("key on", || a.now().data.keys[&0]).await;
    assert_eq!(a.now().data.stills[&1], "Back soon.png");
    a.act(atem::Act::Still { player: 0, still: 1 }).await.unwrap();
    until("still picked", || a.now().data.players[&0] == 1).await;
    a.act(atem::Act::Record { on: true }).await.unwrap();
    until("recording", || a.now().data.recording == Some(true)).await;
    assert_eq!(a.now().data.room, Some(3600));
    assert!(a.act(atem::Act::Stream { on: true }).await.is_err(), "this one can't stream");
    assert!(a.act(atem::Act::Key { key: 3, on: true }).await.is_err());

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
    let p = slides::connect(&at.to_string(), "");
    until("connects", || p.now().up && !p.now().data.playlist.is_empty()).await;
    let d = p.now().data;
    assert_eq!((d.playlist_name.as_str(), d.playlist.len(), d.at, d.timers[0].name.as_str()), ("Sunday", 5, None, "Segment"));
    assert!(p.act(slides::Act::Play { entry: "entry-empty".into() }).await.unwrap_err().contains("placeholder"));
    // A bridge that comes round again: numbered as sung, pictured as listed.
    p.act(slides::Act::Play { entry: "entry-3".into() }).await.unwrap();
    until("arranged", || p.now().data.slides.len() == 7).await;
    let d = p.now().data;
    assert_eq!(d.slides.iter().map(|s| s.picture).collect::<Vec<_>>(), [0, 1, 2, 2, 0, 1, 2]);
    assert_eq!((d.slides[0].text.as_str(), d.slides[6].text.as_str(), d.entry.as_str()), ("Verse line one\nVerse line two", "Bridge", "entry-3"));
    p.act(slides::Act::Slide { at: 6 }).await.unwrap();
    assert_eq!(p.now().data.at, Some(6));
    p.act(slides::Act::Play { entry: "entry-0".into() }).await.unwrap();
    until("song open", || p.now().data.slides.len() == 5 && p.now().data.at == Some(0)).await;
    assert_eq!(p.now().data.slides[2].group, "Chorus");
    p.act(slides::Act::Next).await.unwrap();
    assert_eq!(p.now().data.at, Some(1), "follows at once");
    p.act(slides::Act::Slide { at: 4 }).await.unwrap();
    assert!(p.act(slides::Act::Slide { at: 99 }).await.is_err());
    p.act(slides::Act::Timer { id: "timer-1".into(), seconds: 1500 }).await.unwrap();
    until("timer runs", || p.now().data.timers[0].time == "00:25:00" && p.now().data.timers[0].state == "running").await;
    assert!(!fake.lock().unwrap().got.iter().any(|g| g.starts_with("PUT timer")), "the saved length is never changed");
    assert!(p.act(slides::Act::Timer { id: "../clear".into(), seconds: 1 }).await.is_err());
    p.act(slides::Act::StageMessage { text: "Wrap up".into() }).await.unwrap();
    assert_eq!(fake.lock().unwrap().stage, "Wrap up");
    p.act(slides::Act::ClearStage).await.unwrap();
    assert_eq!(fake.lock().unwrap().stage, "");

    until("the lists", || p.now().data.messages.len() == 1).await;
    let d = p.now().data;
    assert_eq!((d.looks.len(), d.looks[0].on, d.macros[0].name.as_str(), d.stage[0].layout.as_str()), (2, true, "House lights", "layout-1"));
    assert_eq!(d.messages[0].blanks, ["Number"]);
    p.act(slides::Act::Look { id: "look-2".into() }).await.unwrap();
    assert!(p.now().data.looks[1].on, "follows at once");
    p.act(slides::Act::Prop { id: "prop-1".into(), on: true }).await.unwrap();
    assert!(p.now().data.props[0].on);
    p.act(slides::Act::Macro { id: "macro-1".into() }).await.unwrap();
    p.act(slides::Act::StageLayout { screen: "stage-1".into(), layout: "layout-2".into() }).await.unwrap();
    assert_eq!(p.now().data.stage[0].layout, "layout-2");
    p.act(slides::Act::Message { id: "message-1".into(), words: vec![("Number".into(), "42".into()), ("Sneaky".into(), "x".into())] }).await.unwrap();
    assert_eq!(fake.lock().unwrap().message.as_ref().unwrap()[0]["text"]["text"], "42");
    assert_eq!(fake.lock().unwrap().message.as_ref().unwrap().as_array().unwrap().len(), 1, "only blanks it has");
    p.act(slides::Act::HideMessage { id: "message-1".into() }).await.unwrap();
    p.act(slides::Act::AddTime { id: "timer-1".into(), seconds: 300 }).await.unwrap();
    assert_eq!(p.now().data.timers[0].time, "00:30:00");
    for bad in [slides::Act::Look { id: "../x".into() }, slides::Act::Macro { id: "no".into() }, slides::Act::StageLayout { screen: "stage-1".into(), layout: "no".into() }] {
        assert!(p.act(bad).await.is_err());
    }
    assert_eq!(slides::picture(&at.to_string(), "deck-a", 1).await.unwrap(), b"jpeg of deck-a 1");
    assert!(slides::picture(&at.to_string(), "../../x", 1).await.is_err());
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
    assert_eq!((d.dark, d.master, d.looks[1].kind.as_str()), (Some(false), Some(1.0), "list"));
    t.act(titan::Act::Play { id: 1700, fade: None }).await.unwrap();
    assert!(t.now().data.looks[0].on);
    t.act(titan::Act::Play { id: 1701, fade: Some(4.0) }).await.unwrap();
    t.act(titan::Act::Step { id: 1701, back: true }).await.unwrap();
    assert!(t.act(titan::Act::Step { id: 1700, back: false }).await.is_err(), "a plain look has no steps");
    t.act(titan::Act::Release { id: 1700, fade: Some(3.0) }).await.unwrap();
    assert!(!t.now().data.looks[0].on);
    assert!(t.act(titan::Act::Play { id: 5, fade: None }).await.is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn the_desk() {
    let fake = fake::gld::FakeGld::start(0).await.unwrap();
    let g = gld::connect(&fake.address.to_string(), 1);
    until("names", || g.now().data.inputs.get(&20).is_some_and(|c| c.name == "Click")).await;
    let ch = |n: u8| g.now().data.inputs[&n].clone();
    assert_eq!((ch(14).name.as_str(), ch(14).muted, ch(14).db), ("Host", None, None), "not known until it moves");
    until("groups, colours and 48 volts", || { let d = g.now().data; d.dcas.get(&1).is_some_and(|c| c.name == "Band") && d.mixes.get(&1).is_some_and(|c| c.name == "Main") && ch(14).colour == 2 && d.sockets.get(&3).is_some_and(|s| s.phantom == Some(true) && s.name == "Snake 4") }).await;
    let fader = |db: f32| gld::Act::Fader { part: gld::Part::Input, number: 14, db };
    assert!(g.act(fader(-20.0)).await.unwrap_err().contains("once first"), "never moves a fader from nobody knows where");
    // A scene first: it makes every place unknown again until it moves.
    fake.recall(300);
    fake.press_mute(14, true);
    fake.move_fader(14, 0x7F);
    until("hears the desk", || ch(14).muted == Some(true) && ch(14).db == Some(10.0) && g.now().data.scene == Some(300)).await;
    g.act(gld::Act::Mute { part: gld::Part::Input, number: 14, on: false }).await.unwrap();
    until("desk told", || fake.got.lock().unwrap().contains(&vec![0x90, 0x2D, 0x3F])).await;
    g.act(fader(-3.0)).await.unwrap();
    assert_eq!(ch(14).db, Some(-3.0));
    until("fader told", || fake.got.lock().unwrap().ends_with(&[vec![0xB0, 0x63, 0x2D], vec![0xB0, 0x62, 0x17], vec![0xB0, 0x06, 101]])).await;
    assert!(g.act(fader(4.0)).await.is_err(), "not above 0 dB");
    g.act(fader(-30.0)).await.unwrap();
    assert!(g.act(fader(-10.0)).await.is_err(), "no big jumps up");
    g.act(gld::Act::Scene { number: 129 }).await.unwrap();
    until("scene told", || fake.got.lock().unwrap().ends_with(&[vec![0xB0, 0, 1], vec![0xC0, 0]])).await;
    assert!(g.act(gld::Act::Mute { part: gld::Part::Input, number: 99, on: true }).await.is_err());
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

#[tokio::test(flavor = "multi_thread")]
async fn an_atem_whose_hello_gets_lost_is_asked_again() {
    let fake = fake::atem::FakeAtem::start(0).await.unwrap();
    fake.state.lock().unwrap().lose_hello = true;
    let a = atem::connect(&fake.address.to_string());
    until("connects anyway", || a.now().up).await;
    assert_eq!(a.now().data.live, 1);
}

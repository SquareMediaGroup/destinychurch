//! Playback's cues over this Mac's real MIDI, working the pretend ProPresenter.
#![cfg(target_os = "macos")]

mod common;

use std::time::Duration;

use common::*;
use d1p_engine::{booth::Command, gear::*, model::*};
use d1p_gear::fake;
use midir::MidiOutput;

#[tokio::test(flavor = "multi_thread")]
async fn playback_runs_the_slides() {
    let (pro, at) = fake::slides::start(0).await.unwrap();
    let (n, _t) = open("Screen", port(), folder());
    n.start_booth().unwrap();
    // The pretend playlist: 1 Song one, 2 Church news, 3 Sermon, 4 Song two, 5 an empty placeholder.
    let item = |id, name: &str, kind: &str| Item { id, name: name.into(), kind: kind.into(), cue_kind: kind.into(), seconds: Some(300), ..Default::default() };
    n.take_plan(Plan { id: 1, name: "Sunday".into(), items: vec![item(1, "Song one - C", "Song"), item(2, "Welcome", "MC"), item(3, "Song two - G", "Song"), item(4, "Prayer", "Prayers"), item(5, "Notices", "MC"), item(6, "Sermon", "Talk")], ..Default::default() }).unwrap();
    n.set_gear(GearSetup { slides: at.to_string(), tracks: "here".into(), ..Default::default() }).unwrap();
    until("listening", || n.view().gear.tracks.is_some_and(|t| t.up) && n.view().gear.slides.is_some_and(|s| s.up && s.data.playlist.len() == 5)).await;

    // As Playback does it: a MIDI destination on this Mac, by name.
    let out = MidiOutput::new("Playback").unwrap();
    let to = out.ports().into_iter().rfind(|p| out.port_name(p).unwrap().contains("D1 Production")).expect("Playback would see D1 Production");
    let mut out = out.connect(&to, "lyrics").unwrap();
    let mut send = |note: u8, number: u8| {
        out.send(&[0x90, note, number]).unwrap();
        out.send(&[0x80, note, 0]).unwrap();
    };
    let tracks = || n.view().gear.tracks.unwrap().data;
    let up = || { let p = pro.lock().unwrap(); (p.entry, p.slide) };

    // Practice shows what comes, and touches nothing.
    n.act(Command::Tracks { mode: Follow::Practice }).await.unwrap();
    send(18, 4);
    send(19, 2);
    until("shown", || tracks().last == "Slide 2" && tracks().song == "Song two").await;
    assert_eq!(up(), (0, None));
    assert!(n.act(Command::Tracks { mode: Follow::On }).await.is_err(), "needs control first");
    n.act(Command::Control { system: System::Slides, on: true }).await.unwrap();
    n.act(Command::Tracks { mode: Follow::On }).await.unwrap();

    // A song's start, then its slides in the order it is sung.
    n.act(Command::Go { from: None }).await.unwrap();
    for (note, number) in [(17, 1), (18, 1), (19, 1)] {
        send(note, number);
    }
    until("song one", || up() == (0, Some(0))).await;
    send(19, 3);
    until("its chorus", || up() == (0, Some(2))).await;

    // The wrong number: none of that song's slides land on this one.
    for (note, number) in [(18, 3), (19, 1), (19, 2)] {
        send(note, number);
    }
    until("refused", || tracks().left.contains("Sermon") && tracks().last == "Slide 2").await;
    assert_eq!(up(), (0, Some(2)));
    send(18, 5);
    send(19, 1);
    until("no slides there", || tracks().left.contains("no slides")).await;
    assert_eq!(up(), (0, Some(2)));

    // The next song starts before Go: it is coming up, so that is fine. Its
    // bridge comes round twice, and slide 7 is the last of it.
    send(18, 4);
    send(19, 1);
    until("song two", || up() == (3, Some(0))).await;
    send(19, 7);
    until("its last bridge", || up() == (3, Some(6))).await;
    until("all well", || tracks().left.is_empty()).await;
    send(19, 99);
    until("no such slide", || tracks().left.contains("no such slide")).await;
    // Notes meant for something else are left alone.
    send(60, 1);
    tokio::time::sleep(Duration::from_millis(300)).await;
    assert_eq!((up(), tracks().last.as_str()), ((3, Some(6)), "Slide 99"));
}

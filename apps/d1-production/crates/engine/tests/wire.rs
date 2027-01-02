//! Everything the clock can send must be readable at the other end.

use std::collections::BTreeMap;

use d1p_engine::gear::*;
use d1p_engine::model::*;
use d1p_engine::wire::*;

#[test]
fn a_full_booth_survives_the_trip() {
    let cues = StationCues::from([(Station::Lights, Cue { text: "Blue".into(), no_photos: true, fade: Some(4), source: Some(3) })]);
    let position = Position { phase: Phase::Running, item_id: Some(2), started_ms: 5, paused_at: Some(6), paused_ms: 7, shift_ms: 8, done: vec![Done { item_id: 1, started_ms: 1, ended_ms: 2, paused_ms: 0, skipped: true }] };
    let booth = Booth {
        rev: 3,
        term: 2,
        plan: Some(Plan { id: 9, name: "S".into(), date: "2027-01-03".into(), items: vec![Item { id: 2, notes: vec![("Sound".into(), "x".into())], song_key: Some("G".into()), ..Default::default() }], people: BTreeMap::from([(Station::Sound, vec!["Ann".into()])]), read_ms: 1 }),
        at: position.clone(),
        go_locked_until: 1,
        undo: Some(Undo { until_ms: 1, position, ready: BTreeMap::from([(Station::Sound, Ready::Yes)]), lengths: BTreeMap::from([(2, 60)]) }),
        lengths: BTreeMap::from([(2, 60)]),
        talk_choice: BTreeMap::from([(2, TalkLength::OnTime)]),
        ready: BTreeMap::from([(Station::Lights, Ready::No)]),
        cues: CueBook { standard: BTreeMap::from([("song".into(), cues.clone())]), this_plan: BTreeMap::from([(2, cues)]), look_colours: BTreeMap::from([("blue".into(), 3)]), other_plans: vec![KeptCues { plan_id: 4, cues: BTreeMap::from([(7, StationCues::new())]) }], last_time: BTreeMap::from([("a".into(), StationCues::new())]) },
        messages: vec![Message { id: 1, at_ms: 1, from: None, who: "x".into(), text: "y".into() }],
        call: Some(Call { id: 2, at_ms: 1, text: "z".into(), to: vec![Station::Sound], seen: vec![Station::Screen] }),
        photos_held: true,
        bsl: true,
        devices: vec![Device { id: "a".into(), name: "b".into(), station: Some(Station::Cameras), person: "c".into(), phone: false, online: true, address: "d".into(), port: 1 }],
        next_id: 4,
        ready_for: Some(2),
        rehearsal: true,
        control: std::collections::BTreeSet::from([System::Switcher]),
        on_go: std::collections::BTreeSet::from([System::Switcher]),
        talk_timer: Some("Segment".into()),
        fired: vec![Fired { id: 1, system: System::Lights, what: "a".into(), state: FiredState::Failed, why: "b".into() }],
        follow: Follow::Practice,
        tracks: Follow::On,
        loudest: BTreeMap::from([(2, 95)]),
        sound_limit: Some(98),
        patch: BTreeMap::from([(14, "Snake 7".into())]),
        scenes: BTreeMap::from([(3, "Worship".into())]),
        calls: vec![(1, "z".into())],
        checklists: d1p_engine::cues::usual_checklists(),
        ticks: BTreeMap::from([(Station::Sound, std::collections::BTreeSet::from(["a".to_string()]))]),
        reports: vec![Report { plan_id: 1, name: "a".into(), date: "b".into(), planned_finish_ms: 1, finished_ms: 2, rows: vec![ReportRow { name: "a".into(), kind: "b".into(), planned: Some(1), took: 2, started_ms: 3, skipped: false, loudest: Some(94) }], calls: vec![(1, "c".into())] }],
    };
    let sent = serde_json::to_string(&FromClock::State { booth: Box::new(booth.clone()), phones: vec![], now: 1 }).unwrap();
    match serde_json::from_str(&sent).unwrap() {
        FromClock::State { booth: got, .. } => assert_eq!(*got, booth),
        _ => panic!(),
    }
}

/// Gear readings are full of numbered lists, which have broken links before.
#[test]
fn a_full_set_of_gear_survives_the_trip() {
    use d1p_gear::{atem, gld, Reading};
    let source = atem::Source { name: "Slides".into(), short: "PRO".into() };
    let switcher = atem::Switcher { sources: BTreeMap::from([(4, source)]), over: BTreeMap::from([(0, true)]), keys: BTreeMap::from([(1, false)]), aux: BTreeMap::from([(0, 4)]), macros: BTreeMap::from([(7, "Walk-in".into())]), stills: BTreeMap::from([(1, "Welcome".into())]), players: BTreeMap::from([(0, 1)]), fading: Some(0.5), ..Default::default() };
    let strip = || BTreeMap::from([(3, gld::Channel { name: "Host".into(), muted: Some(true), db: Some(-3.5), colour: 2 })]);
    let desk = gld::Desk { inputs: strip(), dcas: strip(), mixes: strip(), fx_sends: strip(), fx_returns: strip(), sockets: BTreeMap::from([(6, gld::Socket { name: "Snake 7".into(), phantom: Some(true), pad: None })]), scene: Some(4) };
    let state = GearState { switcher: Some(Reading { up: true, problem: None, heard_ms: 0, data: switcher }), desk: Some(Reading { up: true, problem: None, heard_ms: 0, data: desk }), ..Default::default() };
    let sent = serde_json::to_string(&FromClock::Gear { state: Box::new(state.clone()) }).unwrap();
    match serde_json::from_str(&sent).unwrap() {
        FromClock::Gear { state: got } => assert_eq!(*got, state),
        _ => panic!(),
    }
    let acts = [GearAct::Cameras(2, d1p_gear::ptz::Act::Shot { number: 4 }), GearAct::Desk(gld::Act::Fader { part: gld::Part::Dca, number: 1, db: -5.0 }), GearAct::Slides(d1p_gear::slides::Act::Message { id: "m".into(), words: vec![("Number".into(), "42".into())] }), GearAct::Switcher(atem::Act::Cut)];
    for act in acts {
        let sent = serde_json::to_string(&ToClock::Work { id: 1, act: act.clone(), at: 5 }).unwrap();
        match serde_json::from_str(&sent).unwrap() {
            ToClock::Work { act: got, .. } => assert_eq!(got, act),
            _ => panic!(),
        }
    }
}

/// The OBS password must not end up in a file, a view or a message.
#[test]
fn the_stream_password_is_never_written_down() {
    let s = GearSetup { stream: "localhost".into(), stream_password: "secret".into(), ..Default::default() };
    assert!(!serde_json::to_string(&s).unwrap().contains("secret"));
}

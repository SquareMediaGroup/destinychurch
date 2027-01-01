//! Everything the clock can send must be readable at the other end.

use std::collections::BTreeMap;

use d1p_engine::model::*;
use d1p_engine::wire::*;

#[test]
fn a_full_booth_survives_the_trip() {
    let cues = StationCues::from([(Station::Lights, Cue { text: "Blue".into(), no_photos: true, fade: Some(4) })]);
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
        calls: vec![(1, "z".into())],
        checklists: d1p_engine::cues::usual_checklists(),
        ticks: BTreeMap::from([(Station::Sound, std::collections::BTreeSet::from(["a".to_string()]))]),
        reports: vec![Report { plan_id: 1, name: "a".into(), date: "b".into(), planned_finish_ms: 1, finished_ms: 2, rows: vec![ReportRow { name: "a".into(), kind: "b".into(), planned: Some(1), took: 2, started_ms: 3, skipped: false }], calls: vec![(1, "c".into())] }],
    };
    let sent = serde_json::to_string(&FromClock::State { booth: Box::new(booth.clone()), phones: vec![], now: 1 }).unwrap();
    match serde_json::from_str(&sent).unwrap() {
        FromClock::State { booth: got, .. } => assert_eq!(*got, booth),
        _ => panic!(),
    }
}

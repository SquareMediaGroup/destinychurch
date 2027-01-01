//! A whole service, run in a moment. Names here are made up.

use d1p_engine::booth::{Command, GO_LOCK_MS, UNDO_MS};
use d1p_engine::model::*;

const MIN: i64 = 60_000;

fn item(id: i64, name: &str, kind: &str, minutes: Option<i64>, at: i64) -> Item {
    Item { id, name: name.into(), kind: kind.into(), seconds: minutes.map(|m| m * 60), planned_ms: at * MIN, cue: minutes.is_none(), talk: kind == "Talk", cue_kind: kind.into(), ..Default::default() }
}
fn plan() -> Plan {
    Plan {
        id: 1,
        name: "Sunday".into(),
        date: "2027-01-03".into(),
        items: vec![
            item(1, "Welcome", "MC", Some(2), 0),
            item(2, "Song one", "Song", Some(5), 2),
            item(3, "Everyone sits", "", None, 7),
            item(4, "Church news", "Video", Some(3), 7),
            item(5, "Prayer", "Prayers", Some(2), 10),
            item(6, "Sermon", "Talk", Some(30), 12),
            item(7, "Blessing", "MC", Some(1), 42),
        ],
        ..Default::default()
    }
}
fn booth() -> Booth {
    let mut b = Booth::default();
    b.take_plan(plan(), 0).unwrap();
    b
}
fn go(b: &mut Booth, now: i64) -> Result<(), String> {
    b.apply(Command::Go { from: b.at.item_id }, "Lead", true, now)
}

#[test]
fn go_walks_the_plan_and_rides_over_cues() {
    let mut b = booth();
    let mut seen = vec![];
    for n in 0..6 {
        go(&mut b, n * MIN).unwrap();
        seen.push(b.at.item_id.unwrap());
    }
    assert_eq!(seen, [1, 2, 4, 5, 6, 7], "the cue (3) is never stopped on");
    go(&mut b, 10 * MIN).unwrap();
    assert_eq!((b.at.phase, b.at.item_id), (Phase::Ended, None));
    assert!(go(&mut b, 20 * MIN).is_err());
}

#[test]
fn a_double_press_moves_once() {
    let mut b = booth();
    go(&mut b, 0).unwrap();
    assert!(go(&mut b, GO_LOCK_MS - 1).is_err());
    assert_eq!(b.at.item_id, Some(1));
    // A late press from a screen that still showed the item before.
    assert!(b.apply(Command::Go { from: None }, "", true, MIN).is_err());
    assert_eq!(b.at.item_id, Some(1));
}

#[test]
fn undo_puts_everything_back_then_runs_out() {
    let mut b = booth();
    go(&mut b, 0).unwrap();
    b.apply(Command::Ready { station: Station::Sound, state: Some(Ready::Yes), item_id: 2 }, "", false, MIN).unwrap();
    go(&mut b, 2 * MIN).unwrap();
    assert!(b.ready.is_empty(), "ready is asked again for each item");
    b.apply(Command::UndoGo, "", true, 2 * MIN + UNDO_MS).unwrap();
    assert_eq!((b.at.item_id, b.at.started_ms), (Some(1), 0));
    assert_eq!(b.ready.get(&Station::Sound), Some(&Ready::Yes));
    go(&mut b, 3 * MIN).unwrap();
    assert!(b.apply(Command::UndoGo, "", true, 3 * MIN + UNDO_MS + 1).is_err());
}

#[test]
fn back_picks_up_the_old_clock() {
    let mut b = booth();
    go(&mut b, 0).unwrap();
    assert!(b.apply(Command::Back, "", true, 5_000).is_err());
    go(&mut b, 2 * MIN).unwrap();
    b.apply(Command::Back, "", true, 3 * MIN).unwrap();
    assert_eq!((b.at.item_id, b.at.started_ms), (Some(1), 0));
}

#[test]
fn a_jump_says_what_it_skipped_and_back_forgets_it() {
    let mut b = booth();
    go(&mut b, 0).unwrap();
    assert!(b.apply(Command::Jump { item_id: 3 }, "", true, MIN).is_err(), "not onto a cue");
    b.apply(Command::Jump { item_id: 6 }, "", true, MIN).unwrap();
    assert_eq!(b.at.done.iter().filter(|d| d.skipped).map(|d| d.item_id).collect::<Vec<_>>(), [2, 4, 5]);
    b.apply(Command::Back, "", true, 2 * MIN).unwrap();
    assert_eq!(b.at.item_id, Some(1));
    assert!(b.at.done.is_empty());
}

#[test]
fn pausing_stops_the_clock() {
    let mut b = booth();
    go(&mut b, 0).unwrap();
    b.apply(Command::Pause { on: true }, "", true, 10_000).unwrap();
    b.apply(Command::Pause { on: false }, "", true, 40_000).unwrap();
    assert_eq!((b.at.paused_ms, b.at.paused_at), (30_000, None));
}

#[test]
fn a_late_talk_keeps_its_length_unless_the_tech_lead_shortens_it() {
    let late = |choice: Option<TalkLength>| {
        let mut b = booth();
        b.apply(Command::Jump { item_id: 5 }, "", true, 10 * MIN).unwrap();
        if let Some(choice) = choice {
            b.apply(Command::TalkLength { item_id: 6, choice }, "", true, 11 * MIN).unwrap();
        }
        go(&mut b, 17 * MIN).unwrap(); // planned at 12
        b.lengths.get(&6).copied()
    };
    assert_eq!(late(None), None);
    assert_eq!(late(Some(TalkLength::Full)), None);
    assert_eq!(late(Some(TalkLength::OnTime)), Some(25 * 60));
}

#[test]
fn undoing_a_shortened_talk_gives_the_length_back() {
    let mut b = booth();
    b.apply(Command::Jump { item_id: 5 }, "", true, 10 * MIN).unwrap();
    b.apply(Command::TalkLength { item_id: 6, choice: TalkLength::OnTime }, "", true, 11 * MIN).unwrap();
    go(&mut b, 17 * MIN).unwrap();
    b.apply(Command::UndoGo, "", true, 17 * MIN + 1).unwrap();
    assert!(b.lengths.is_empty());
}

#[test]
fn photos_stop_for_prayer_and_by_hand() {
    let mut b = booth();
    b.apply(Command::Jump { item_id: 4 }, "", true, 0).unwrap();
    assert!(!b.no_photos());
    go(&mut b, MIN).unwrap();
    assert!(b.no_photos(), "prayers");
    go(&mut b, 2 * MIN).unwrap();
    assert!(!b.no_photos(), "clears by itself");
    b.apply(Command::HoldPhotos { on: true }, "", true, 3 * MIN).unwrap();
    assert!(b.no_photos());
}

#[test]
fn cues_start_standard_change_for_one_item_and_lock() {
    let mut b = booth();
    let song = b.plan.as_ref().unwrap().items[1].clone();
    assert_eq!(b.cue(&song, Station::Screen).unwrap().text, "Song words");
    let mine = Cue { text: "Verse 2 first".into(), ..Default::default() };
    let set = |cue| Command::SetCue { item_id: 2, station: Station::Screen, cue };
    b.apply(set(Some(mine)), "", false, 0).unwrap();
    assert_eq!(b.cue(&song, Station::Screen).unwrap().text, "Verse 2 first");
    go(&mut b, 0).unwrap();
    assert!(b.apply(set(None), "", false, 1).is_err(), "a team's cues lock when the service starts");
    b.apply(set(None), "", true, 1).unwrap();
    assert_eq!(b.cue(&song, Station::Screen).unwrap().text, "Song words");
}

#[test]
fn a_call_shows_who_has_seen_it() {
    let mut b = booth();
    b.apply(Command::Call { text: " Last verse twice ".into(), to: vec![] }, "", true, 0).unwrap();
    for _ in 0..2 {
        let call_id = b.call.as_ref().unwrap().id;
        b.apply(Command::SeenCall { station: Station::Sound, call_id }, "", false, 1).unwrap();
    }
    let c = b.call.clone().unwrap();
    assert_eq!((c.text.as_str(), c.seen), ("Last verse twice", vec![Station::Sound]));
    assert!(b.apply(Command::Call { text: "  ".into(), to: vec![] }, "", true, 0).is_err());
}

#[test]
fn a_newer_plan_says_what_changed_and_keeps_cues() {
    let mut b = booth();
    b.apply(Command::SetCue { item_id: 2, station: Station::Lights, cue: Some(Cue { text: "Blue".into(), ..Default::default() }) }, "", false, 0).unwrap();
    let mut p = plan();
    p.items.push(item(8, "Notices", "MC", Some(1), 43));
    p.items.remove(4);
    p.items[1].seconds = Some(360);
    let news = b.take_plan(p, 1).unwrap().unwrap();
    assert_eq!(news, "Added Notices. Taken out: Prayer. New length: Song one.");
    assert_eq!(b.messages.last().unwrap().text, news);
    assert!(b.cues.this_plan.contains_key(&2));
    assert_eq!(b.take_plan(b.plan.clone().unwrap(), 2).unwrap(), None, "nothing to say when nothing changed");
    go(&mut b, 3).unwrap();
    assert!(b.take_plan(plan(), 4).is_err(), "locked while running");
}

#[test]
fn a_look_keeps_its_colour_and_fade() {
    let mut b = booth();
    b.apply(Command::LookColour { look: " Blue ".into(), colour: 99 }, "", false, 0).unwrap();
    assert_eq!(b.cues.look_colours.get("blue"), Some(&7));
    let cue = Cue { text: "Blue".into(), fade: Some(4), ..Default::default() };
    b.apply(Command::SetCue { item_id: 2, station: Station::Lights, cue: Some(cue) }, "", false, 0).unwrap();
    let song = b.plan.as_ref().unwrap().items[1].clone();
    assert_eq!(b.cue(&song, Station::Lights).unwrap().fade, Some(4));
}

#[test]
fn ready_is_about_one_item() {
    let mut b = booth();
    let ready = |item_id| Command::Ready { station: Station::Sound, state: Some(Ready::Yes), item_id };
    // Said at nine in the morning about the first item...
    b.apply(ready(1), "", false, 0).unwrap();
    // ...doesn't count for the next, when somebody else answers about that.
    b.apply(Command::Ready { station: Station::Lights, state: Some(Ready::Yes), item_id: 2 }, "", false, 1).unwrap();
    assert_eq!((b.ready.len(), b.ready_for), (1, Some(2)));
    go(&mut b, MIN).unwrap();
    assert!(b.apply(ready(1), "", false, MIN).is_err(), "pressed just after Go, about the wrong item");
    b.apply(ready(2), "", false, MIN).unwrap();
}

#[test]
fn a_rehearsal_locks_nothing_and_leaves_nothing() {
    let mut b = booth();
    b.apply(Command::Rehearse { on: true }, "", true, 0).unwrap();
    b.apply(Command::Jump { item_id: 4 }, "", true, 90 * MIN).unwrap();
    assert_eq!(b.at.shift_ms, 83 * MIN, "counts from the first press");
    let cue = Command::SetCue { item_id: 2, station: Station::Lights, cue: Some(Cue { text: "Blue".into(), ..Default::default() }) };
    b.apply(cue, "", false, 91 * MIN).unwrap();
    b.take_plan(plan(), 91 * MIN).unwrap();
    for n in 92..96 {
        go(&mut b, n * MIN).unwrap();
    }
    assert!(b.reports.is_empty());
    b.apply(Command::Rehearse { on: false }, "", true, 99 * MIN).unwrap();
    assert_eq!((b.at.phase, b.rehearsal, b.at.done.len()), (Phase::Before, false, 0));
    assert!(b.cues.this_plan.contains_key(&2), "cues changed in rehearsal stay");
    go(&mut b, 0).unwrap();
    assert!(b.apply(Command::Rehearse { on: true }, "", true, MIN).is_err(), "never in the middle of a real one");
}

#[test]
fn a_call_is_logged_and_ends_at_go() {
    let mut b = booth();
    go(&mut b, 0).unwrap();
    b.apply(Command::Call { text: "Wrap up".into(), to: vec![Station::Screen] }, "Kay", true, 1).unwrap();
    assert_eq!(b.messages.last().unwrap().text, "Screen: Wrap up");
    go(&mut b, MIN).unwrap();
    assert!(b.call.is_none());
}

#[test]
fn a_service_leaves_a_report() {
    let mut b = booth();
    for (n, at) in [0, 2, 8, 11, 13, 50, 52].iter().enumerate() {
        go(&mut b, at * MIN).unwrap_or_else(|e| panic!("{n}: {e}"));
    }
    let r = &b.reports[0];
    let took = |name: &str| r.rows.iter().find(|x| x.name == name).unwrap().took;
    assert_eq!((took("Song one"), took("Sermon"), r.finished_ms, r.planned_finish_ms), (360, 37 * 60, 52 * MIN, 43 * MIN));
}

#[test]
fn cues_come_back_with_their_plan_and_are_offered_by_name() {
    let mut b = booth();
    let cue = Cue { text: "Two vocals".into(), ..Default::default() };
    b.apply(Command::SetCue { item_id: 2, station: Station::Sound, cue: Some(cue.clone()) }, "", false, 0).unwrap();
    b.take_plan(Plan { id: 2, ..plan() }, 1).unwrap();
    assert!(b.cues.this_plan.is_empty());
    assert_eq!(b.cues.last_time["song one"][&Station::Sound], cue);
    b.take_plan(plan(), 2).unwrap();
    assert_eq!(b.cues.this_plan[&2][&Station::Sound], cue);
}

#[test]
fn the_sermon_can_be_cut_short_while_it_runs() {
    let mut b = booth();
    b.apply(Command::Jump { item_id: 6 }, "", true, 12 * MIN).unwrap();
    b.apply(Command::SetLength { item_id: 6, seconds: 20 * 60 }, "", true, 20 * MIN).unwrap();
    assert_eq!(b.lengths.get(&6), Some(&1200));
}

#[test]
fn checklists_tick_and_start_from_the_churchs_own() {
    let mut b = Booth { checklists: d1p_engine::cues::usual_checklists(), ..booth() };
    let line = b.checklists[&Station::Sound][&When::Before][0].clone();
    b.apply(Command::Tick { station: Station::Sound, line: line.clone(), on: true }, "", false, 0).unwrap();
    assert!(b.ticks[&Station::Sound].contains(&line));
    assert!(b.apply(Command::Tick { station: Station::Sound, line: "Make tea".into(), on: true }, "", false, 0).is_err());
    assert!(b.checklists.values().flat_map(|c| c.values().flatten()).all(|l| !l.contains("Moments")));
}

#[test]
fn got_it_only_answers_the_call_it_was_pressed_on() {
    let mut b = booth();
    let call = |t: &str| Command::Call { text: t.into(), to: vec![] };
    b.apply(call("Chorus again"), "", true, 0).unwrap();
    let old = b.call.as_ref().unwrap().id;
    b.apply(call("Straight on"), "", true, 1).unwrap();
    b.apply(Command::SeenCall { station: Station::Sound, call_id: old }, "", false, 2).unwrap();
    assert!(b.call.unwrap().seen.is_empty());
}

#[test]
fn putting_the_computers_time_back_never_locks_go() {
    let mut b = booth();
    go(&mut b, 60 * MIN).unwrap();
    go(&mut b, 50 * MIN).unwrap();
}

#[test]
fn choosing_the_full_talk_after_going_back_gives_it_back() {
    let mut b = booth();
    b.apply(Command::Jump { item_id: 5 }, "", true, 10 * MIN).unwrap();
    let pick = |choice| Command::TalkLength { item_id: 6, choice };
    b.apply(pick(TalkLength::OnTime), "", true, 11 * MIN).unwrap();
    go(&mut b, 17 * MIN).unwrap();
    assert!(b.lengths.contains_key(&6));
    b.apply(Command::Back, "", true, 18 * MIN).unwrap();
    b.apply(pick(TalkLength::Full), "", true, 18 * MIN).unwrap();
    go(&mut b, 19 * MIN).unwrap();
    assert!(!b.lengths.contains_key(&6));
}

#[test]
fn a_service_that_starts_late_still_starts_at_its_start() {
    const MIN: i64 = 60_000;
    let item = |id: i64, mins: i64, at: i64, kind: &str, name: &str| Item { id, name: name.into(), kind: kind.into(), seconds: Some(mins * 60), planned_ms: at * MIN, ..Default::default() };
    let labelled = Plan { items: vec![item(1, 15, 0, "Pre-service", "Arrive"), item(2, 5, 25, "Video", "Countdown"), item(3, 5, 30, "MC", "Welcome"), item(4, 5, 35, "Song", "Song"), item(5, 30, 40, "Talk", "Sermon")], ..Default::default() };
    let first = |p: &Plan, m: i64| p.starting_stop(m * MIN).unwrap().id;
    assert_eq!([2, 24, 29, 36, 50].map(|m| first(&labelled, m)), [1, 2, 3, 3, 3]);
    let unlabelled = Plan { items: vec![item(1, 60, 0, "MC", "Sound check"), item(2, 5, 145, "MC", "Welcome"), item(3, 5, 150, "Song", "Song"), item(4, 30, 155, "Talk", "Sermon")], ..Default::default() };
    assert_eq!([-10, 20, 144, 149, 400].map(|m| first(&unlabelled, m)), [1, 1, 2, 2, 1], "the same as src/lib/time.test.ts");
}

#[test]
fn a_mistaken_back_can_be_undone() {
    let item = |id: i64| Item { id, name: format!("Item {id}"), kind: "MC".into(), seconds: Some(300), ..Default::default() };
    let mut b = Booth { plan: Some(Plan { items: (1..=6).map(item).collect(), ..Default::default() }), ..Default::default() };
    let mut t = 1_000_000_000_000;
    let mut press = |b: &mut Booth, c: Command, after: i64| { t += after; b.apply(c, "", true, t) };
    press(&mut b, Command::Go { from: None }, 0).unwrap();
    press(&mut b, Command::Jump { item_id: 5 }, 5000).unwrap();
    press(&mut b, Command::UndoGo, 500).unwrap();
    assert!(press(&mut b, Command::UndoGo, 200).unwrap_err().contains("nothing to undo"), "a double click does nothing more");
    press(&mut b, Command::Jump { item_id: 5 }, 5000).unwrap();
    assert!(press(&mut b, Command::Back, 300).is_err(), "not straight after a press");
    press(&mut b, Command::Back, 5000).unwrap();
    assert_eq!(b.at.item_id, Some(1));
    press(&mut b, Command::UndoGo, 1000).unwrap();
    assert_eq!(b.at.item_id, Some(5));
}

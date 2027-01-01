//! The shape of a real plan page's data, with made-up names and items.

use d1p_engine::booth::Command;
use d1p_engine::model::{Booth, Station};
use d1p_engine::plan_link::{parse, read};
use serde_json::{json, Value};

const LINK: &str = "https://destinytees.churchsuite.com/-/plans/abc12xyz";
/// 2026-12-20 00:00 in London.
const DAY: i64 = 1_797_724_800_000;
const MIN: i64 = 60_000;

fn row(id: i64, at: &str, seconds: i64, kind: &str, name: &str) -> Value {
    json!({"id": id.to_string(), "name": name, "type_name": kind, "duration": seconds, "is_break": false, "calculated_time_start": format!("2026-12-20 {at}"), "comment": null, "notes": [], "people": []})
}
fn page() -> Value {
    let who = |first: &str, roles: Value| json!({"first_name": first, "last_name": "Secret", "roles": roles});
    let mut roll = row(3, "10:30:00", 1500, "Video", "Pre-service Roll");
    roll["people"] = json!([who("Ann", json!({"4": "Lights"})), who("Bob", json!({"9": "Cameras", "53": "Devotion"})), who("Cat", json!({"1": "Tech Lead"})), who("Dan", json!({"7": "Parking"})), who("Eve", json!({"2": "Sound"})), who("Fay", json!({"3": "Photography"}))]);
    let mut prayer = row(6, "11:03:00", 60, "Prayers", "Opening Prayer");
    prayer["people"] = json!([who("Gus", json!([]))]);
    prayer["comment"] = json!("After the prayer say:<br />\r\n<br />\r\nI will now invite our reader");
    json!({"name": "Sunday", "date": "2026-12-20", "time_start": "08:30:00", "items": [
        row(1, "08:30:00", 3600, "Misc", "Set up"),
        {"id": null, "is_break": true, "duration": 900, "calculated_time_start": "2026-12-20 09:30:00", "people": []},
        roll,
        row(4, "10:55:00", 300, "Video", "Countdown"),
        row(5, "11:00:00", 180, "Welcome", "Welcome"),
        prayer,
        row(7, "11:04:00", 60, "Talk", "Introduce the children"),
        row(8, "11:05:00", 1800, "Talk", "Sermon"),
        row(9, "11:35:00", 15, "MC", "Invite everyone to stand"),
        row(10, "11:35:15", 285, "Song", "Last song"),
        row(11, "11:40:00", 1500, "Video", "Post-service roll"),
        row(12, "12:05:00", 0, "Post-service", "Refreshments"),
    ]})
}

#[test]
fn only_churchsuite_plan_pages_are_opened() {
    assert_eq!(parse(&format!("  {LINK}?print=1 ")).unwrap().url, LINK);
    for bad in ["http://destinytees.churchsuite.com/-/plans/abc", "https://evil.com/-/plans/abc", "https://churchsuite.com.evil.com/-/plans/abc", "https://evil.com/x.churchsuite.com/-/plans/abc", "https://a@evil.com#.churchsuite.com/-/plans/abc", "https://destinytees.churchsuite.com/planning", "https://destinytees.churchsuite.com/-/plans/", "https://destinytees.churchsuite.com/-/plans/..%2f", "javascript:alert(1)", ""] {
        assert!(parse(bad).is_err(), "{bad}");
    }
    assert_eq!(parse(LINK).unwrap().id, parse(LINK).unwrap().id);
    assert_ne!(parse(LINK).unwrap().id, parse("https://destinytees.churchsuite.com/-/plans/abc12xyy").unwrap().id);
}

#[test]
fn reads_the_page() {
    let p = read(&parse(LINK).unwrap(), &page(), 0).unwrap();
    let item = |id: i64| p.item(id).unwrap();
    assert_eq!((p.name.as_str(), p.date.as_str(), p.items.len()), ("Sunday", "2026-12-20", 11), "the break is left out");
    assert_eq!(item(4).planned_ms, DAY + (10 * 60 + 55) * MIN);
    assert_eq!(item(6).comment, "After the prayer say:\nI will now invite our reader");
    assert_eq!(item(6).people, ["Gus"]);
    assert!(item(3).people.is_empty(), "a whole serving team isn't who is on stage");
    assert!(!item(9).cue, "15 seconds is still an item");
    assert!(item(12).cue);
    assert_eq!(p.items.iter().filter(|i| i.talk).map(|i| i.id).collect::<Vec<_>>(), [8], "not the short link");
    assert_eq!(p.items.iter().filter(|i| i.after).map(|i| i.id).collect::<Vec<_>>(), [11, 12]);
    let on = |s| p.people.get(&s).cloned().unwrap_or_default();
    assert_eq!((on(Station::Lead), on(Station::Sound), on(Station::Cameras), on(Station::Lights), on(Station::Photography), on(Station::Screen)), (vec!["Cat".into()], vec!["Eve".into()], vec!["Bob".into()], vec!["Ann".into()], vec!["Fay".into()], vec![]));
    assert!(!serde_json::to_string(&p).unwrap().contains("Secret"));
}

#[test]
fn nonsense_is_refused() {
    let l = parse(LINK).unwrap();
    for bad in [json!({}), json!({"items": []}), json!({"items": "x", "date": "2026-12-20"}), json!({"items": [{"is_break": true}], "date": "2026-12-20"}), json!({"items": [row(1, "x", 1, "", "")]})] {
        assert!(read(&l, &bad, 0).is_err(), "{bad}");
    }
}

#[test]
fn an_old_plan_runs_as_if_it_were_today() {
    let mut b = Booth::default();
    b.take_plan(read(&parse(LINK).unwrap(), &page(), 0).unwrap(), 0).unwrap();
    let later = DAY + 12 * 24 * 60 * MIN;
    b.apply(Command::Jump { item_id: 7 }, "", true, later).unwrap();
    assert_eq!(b.plan.as_ref().unwrap().item(7).unwrap().planned_ms + b.at.shift_ms, later);
    b.apply(Command::TalkLength { item_id: 8, choice: d1p_engine::model::TalkLength::OnTime }, "", true, later).unwrap();
    b.apply(Command::Go { from: Some(7) }, "", true, later + 3 * MIN).unwrap();
    assert_eq!(b.lengths.get(&8), Some(&(28 * 60)), "two minutes late, not twelve days");
    b.apply(Command::StartAgain, "", true, later).unwrap();
    assert_eq!(b.at.shift_ms, 0);
    b.apply(Command::Go { from: None }, "", true, DAY + 11 * 60 * MIN).unwrap();
    assert_eq!(b.at.shift_ms, 0, "on the day, late means late");
}

#[test]
fn go_starts_near_the_time_of_day() {
    let start = |minute: i64| {
        let mut b = Booth::default();
        b.take_plan(read(&parse(LINK).unwrap(), &page(), 0).unwrap(), 0).unwrap();
        b.apply(Command::Go { from: None }, "", true, DAY + minute * MIN).unwrap();
        b.at.item_id.unwrap()
    };
    assert_eq!([start(8 * 60), start(10 * 60 + 54), start(11 * 60), start(15 * 60)], [1, 4, 5, 1]);
}

//! Shapes from ChurchSuite's own API description (planning.yaml, rotas.yaml). Names are made up.

use std::collections::BTreeMap;

use d1p_engine::churchsuite::*;
use d1p_engine::model::Station;
use serde_json::json;

fn name(id: i64, date: &str, time: &str) -> PlanName {
    PlanName { id, name: "Sunday".into(), date: date.into(), time: time.into() }
}
/// 2027-01-03 10:30 in London (winter, so the same as UTC).
const JAN_3_1030: i64 = 1_798_972_200_000;

#[test]
fn reads_a_plan() {
    let items = [
        json!({"id": 2, "order": 2, "type": "song", "name": "Song one", "type_id": null, "duration": null, "time_start": "10:32:00", "comment": null, "notes": null, "people": null, "settings": {"key": "E", "scale": "minor", "tempo": 70, "meter": "4/4"}}),
        json!({"id": 1, "order": 1, "type": "item", "name": "Welcome", "type_id": 5, "duration": 120, "time_start": "10:30:00", "comment": "<p>Pulpit off &amp; away</p><p>Smile</p>", "people": [{"first_name": "Ann", "last_name": "Secret"}], "notes": [{"note_category_id": "x", "name": "Sound", "note": "Mic 2"}], "settings": null}),
        json!({"id": 3, "order": 3, "type": "item", "name": "Everyone stands", "type_id": null, "duration": null, "time_start": "10:36:00", "comment": "", "people": [], "notes": [], "settings": null}),
    ];
    let p = to_plan(&name(9, "2027-01-03", "10:30"), &items, &[json!({"id": 5, "name": "MC"})], BTreeMap::new(), 0);
    let row = |i: usize| &p.items[i];
    assert_eq!((row(0).name.as_str(), row(0).kind.as_str(), row(0).seconds, row(0).planned_ms), ("Welcome", "MC", Some(120), JAN_3_1030));
    assert_eq!(row(0).comment, "Pulpit off & away\nSmile");
    assert_eq!(row(0).people, ["Ann"]);
    assert_eq!(row(0).notes, [("Sound".to_string(), "Mic 2".to_string())]);
    assert_eq!((row(1).kind.as_str(), row(1).song_key.as_deref(), row(1).cue), ("Song", Some("Em"), false));
    assert!(row(2).cue);
    assert!(!serde_json::to_string(&p).unwrap().contains("Secret"), "surnames never leave ChurchSuite");
}

#[test]
fn summer_time_is_an_hour_earlier() {
    let p = to_plan(&name(9, "2027-07-04", "10:30"), &[json!({"id": 1, "order": 1, "type": "item", "name": "A", "duration": 60, "time_start": "10:30:00"})], &[], BTreeMap::new(), 0);
    assert_eq!(chrono::DateTime::from_timestamp_millis(p.items[0].planned_ms).unwrap().format("%H:%M").to_string(), "09:30");
}

#[test]
fn opens_todays_plan_until_it_is_long_over() {
    let plans = [name(1, "2027-01-03", "10:30"), name(2, "2027-01-03", "18:00"), name(3, "2027-01-10", "10:30")];
    let hour = 3_600_000;
    let at = |h: i64| pick_plan(&plans, JAN_3_1030 + h * hour).map(|p| p.id);
    assert_eq!((at(-24), at(1), at(4), at(12), at(400)), (Some(1), Some(1), Some(2), Some(3), None));
}

#[test]
fn drafts_are_left_out() {
    let raw = [json!({"id": 1, "status": "draft", "name": "x", "date": "2027-01-03", "time": "10:30:00"}), json!({"id": 2, "status": "published", "name": "y", "date": "2027-01-03", "time": "10:30:00"})];
    assert_eq!(plan_names(&raw).iter().map(|p| p.id).collect::<Vec<_>>(), [2]);
}

#[test]
fn finds_who_is_on_each_station() {
    let serve = |first: &str, date: i64, rota: i64, roles: serde_json::Value, status: &str| json!({"id": 1, "person": {"type": "addressbook_contact", "id": 4, "first_name": first, "last_name": "Secret"}, "date_id": date, "rota_id": rota, "role_ids": roles, "status": status});
    let r = Rota {
        dates: vec![json!({"id": 1, "rota_id": 1, "serving_at": "2027-01-03T10:30:00Z"}), json!({"id": 2, "rota_id": 1, "serving_at": "2027-01-10T10:30:00Z"}), json!({"id": 3, "rota_id": 2, "serving_at": "2027-01-03T10:30:00Z"})],
        servings: vec![
            serve("Ann", 1, 1, json!([7]), "accepted"),
            serve("Bob", 1, 1, json!([8]), "declined"),
            serve("Cat", 2, 1, json!([7]), "accepted"),
            serve("Dan", 3, 2, json!([]), "pending"),
            serve("Eve", 1, 1, json!([9]), "accepted"),
        ],
        rotas: vec![json!({"id": 1, "name": "Tech Team", "ministry_id": 1}), json!({"id": 2, "name": "Photography", "ministry_id": 2})],
        ministries: vec![json!({"id": 1, "name": "Production"})],
        roles: vec![json!({"id": 7, "name": "Sound"}), json!({"id": 8, "name": "Lights"}), json!({"id": 9, "name": "Tech Lead"})],
    };
    let on = people_on("2027-01-03", &r);
    assert_eq!(on, BTreeMap::from([(Station::Lead, vec!["Eve".into()]), (Station::Sound, vec!["Ann".into()]), (Station::Photography, vec!["Dan".into()])]));
}

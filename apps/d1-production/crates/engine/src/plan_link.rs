//! Reads a plan from its public ChurchSuite page, the link people share:
//! https://<church>.churchsuite.com/-/plans/<code>. No keys and no API.
//!
//! The app opens that page in a window (src-tauri/src/plan_page.rs) and hands
//! what the page shows to `read`. Nothing here goes near the network.

use std::collections::BTreeMap;

use serde_json::Value;

use crate::churchsuite::{moment, plain, station_named};
use crate::cues::{cue_kind, is_after, is_talk};
use crate::model::{Item, Plan, Station};

/// More people than this on one item is a serving team, not who is on stage.
const ON_STAGE: usize = 5;
/// "Talk" is used for short links too. The sermon is the longest, if it's this long.
const SERMON_SECONDS: i64 = 10 * 60;

#[derive(Debug, Clone, PartialEq)]
pub struct PlanLink {
    pub url: String,
    pub id: i64,
}

/// Checks a pasted link. Only ChurchSuite's own plan pages are ever opened.
pub fn parse(pasted: &str) -> Result<PlanLink, String> {
    let wrong = || "That isn't a ChurchSuite plan link. It should look like https://destinytees.churchsuite.com/-/plans/abc123.".to_string();
    let rest = pasted.trim().strip_prefix("https://").ok_or_else(wrong)?;
    let (host, path) = rest.split_once('/').ok_or_else(wrong)?;
    let church = host.strip_suffix(".churchsuite.com").ok_or_else(wrong)?;
    let code = path.strip_prefix("-/plans/").ok_or_else(wrong)?.split(['/', '?', '#']).next().unwrap_or_default();
    let simple = |s: &str, most: usize| !s.is_empty() && s.len() <= most && s.bytes().all(|b| b.is_ascii_alphanumeric());
    if !simple(&church.replace('-', ""), 60) || !simple(code, 12) {
        return Err(wrong());
    }
    // The code names the plan for good, so it makes a steady id.
    let id = i64::from_str_radix(&code.to_lowercase(), 36).map_err(|_| wrong())?;
    Ok(PlanLink { url: format!("https://{host}/-/plans/{code}"), id })
}

/// "2026-12-20 08:30:00", in the church's time.
fn when(v: &Value) -> Option<i64> {
    let (date, time) = v.as_str()?.split_once(' ')?;
    moment(date, time)
}
fn words(v: &Value, most: usize) -> String {
    v.as_str().unwrap_or_default().trim().chars().take(most).collect()
}

/// Turns what the page shows into our plan. First names only.
pub fn read(link: &PlanLink, page: &Value, now: i64) -> Result<Plan, String> {
    let rows = page["items"].as_array().filter(|r| !r.is_empty()).ok_or("That plan has no items yet.")?;
    let mut people: BTreeMap<Station, Vec<String>> = BTreeMap::new();
    let mut items: Vec<Item> = vec![];
    for r in rows.iter().take(300) {
        // A break is only a gap in the times.
        if r["is_break"] == true {
            continue;
        }
        let Some(id) = r["id"].as_str().and_then(|s| s.parse().ok()).or_else(|| r["id"].as_i64()) else { continue };
        let mut names = vec![];
        for p in r["people"].as_array().into_iter().flatten() {
            let first = words(&p["first_name"], 40);
            if first.is_empty() {
                continue;
            }
            // Roles come as {"4": "Lights"}, or [] when there are none.
            for station in p["roles"].as_object().into_iter().flat_map(|o| o.values()).filter_map(|v| station_named(v.as_str()?)) {
                let on = people.entry(station).or_default();
                if !on.contains(&first) {
                    on.push(first.clone());
                }
            }
            if !names.contains(&first) {
                names.push(first);
            }
        }
        if names.len() > ON_STAGE {
            names.clear();
        }
        let (name, kind) = (words(&r["name"], 200), words(&r["type_name"], 60));
        let seconds = r["duration"].as_i64().filter(|s| *s > 0);
        let planned_ms = when(&r["calculated_time_start"]).or_else(|| items.last().map(|i: &Item| i.planned_ms + i.seconds.unwrap_or(0) * 1000)).unwrap_or(now);
        items.push(Item {
            id,
            after: is_after(&kind, &name),
            name: if name.is_empty() { "Item".into() } else { name },
            kind,
            seconds,
            planned_ms,
            comment: plain(r["comment"].as_str().unwrap_or_default()).chars().take(2000).collect(),
            people: names,
            notes: r["notes"].as_array().into_iter().flatten().map(|n| (words(&n["name"], 60), plain(n["note"].as_str().unwrap_or_default()))).filter(|(_, n)| !n.is_empty()).collect(),
            song_key: None,
            cue: seconds.is_none(),
            talk: false,
            cue_kind: String::new(),
        });
    }
    if items.is_empty() {
        return Err("That plan has no items yet.".into());
    }
    if items.iter().all(|i| i.cue) {
        items.iter_mut().for_each(|i| i.cue = false);
    }
    mark_sermon(&mut items);
    let name = words(&page["name"], 120);
    let date = page["date"].as_str().and_then(|d| d.get(..10)).ok_or("That page has no date on it.")?.to_string();
    Ok(Plan { id: link.id, name: if name.is_empty() { "Service plan".into() } else { name }, date, items, people, read_ms: now })
}

pub fn mark_sermon(items: &mut [Item]) {
    let longest = items.iter().enumerate().filter(|(_, i)| is_talk(&i.kind) && i.seconds >= Some(SERMON_SECONDS)).max_by_key(|(n, i)| (i.seconds, std::cmp::Reverse(*n))).map(|(n, _)| n);
    for (n, i) in items.iter_mut().enumerate() {
        i.talk = Some(n) == longest;
        i.cue_kind = cue_kind(&i.kind, &i.name, i.talk);
    }
}

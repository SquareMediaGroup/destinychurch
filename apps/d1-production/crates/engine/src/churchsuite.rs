//! Reads the plan and the rota from ChurchSuite. Read-only: D1 Production never
//! changes anything there, and has its own OAuth App (Account > OAuth Apps)
//! with the scopes `planning.read` and `rotas.read`.
//!
//! The top half turns ChurchSuite's answers into our plan and has no network
//! in it. Left out on purpose: surnames, lyrics, chord charts and plan questions.

use std::collections::{BTreeMap, HashMap};
use std::time::Duration;

use chrono::{DateTime, NaiveDate, NaiveDateTime, NaiveTime, TimeZone, Utc};
use chrono_tz::Europe::London;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::model::{Item, Plan, Station};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlanName {
    pub id: i64,
    pub name: String,
    pub date: String,
    pub time: String,
}

fn text(v: &Value, key: &str) -> String {
    v[key].as_str().unwrap_or_default().trim().to_string()
}
fn id(v: &Value, key: &str) -> Option<i64> {
    v[key].as_i64().filter(|n| *n > 0)
}

/// Comments can carry tags from ChurchSuite's editor.
pub fn plain(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(open) = rest.find('<') {
        out.push_str(&rest[..open]);
        let Some(close) = rest[open..].find('>') else {
            out.push_str(&rest[open..]);
            rest = "";
            break;
        };
        let tag = rest[open + 1..open + close].to_lowercase();
        if ["br", "/p", "/div", "/li"].iter().any(|t| tag.starts_with(t)) {
            out.push('\n');
        }
        rest = &rest[open + close + 1..];
    }
    out.push_str(rest);
    let out = out.replace("&nbsp;", " ").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace("&#039;", "'").replace("&amp;", "&");
    out.lines().map(str::trim).filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n")
}

/// A date and a time in the church's time zone, as a moment.
pub(crate) fn moment(date: &str, time: &str) -> Option<i64> {
    let d = NaiveDate::parse_from_str(date.get(..10)?, "%Y-%m-%d").ok()?;
    let t = NaiveTime::parse_from_str(time, "%H:%M:%S").or_else(|_| NaiveTime::parse_from_str(time, "%H:%M")).ok()?;
    London.from_local_datetime(&NaiveDateTime::new(d, t)).earliest().map(|m| m.timestamp_millis())
}

pub fn london_date(ms: i64) -> String {
    Utc.timestamp_millis_opt(ms).single().unwrap_or_default().with_timezone(&London).format("%Y-%m-%d").to_string()
}

pub fn plan_names(raw: &[Value]) -> Vec<PlanName> {
    let mut out: Vec<PlanName> = raw
        .iter()
        .filter(|p| p["status"] == "published")
        .filter_map(|p| Some(PlanName { id: id(p, "id")?, name: text(p, "name"), date: text(p, "date").get(..10)?.to_string(), time: text(p, "time").get(..5).unwrap_or_default().to_string() }))
        .collect();
    out.sort_by(|a, b| (&a.date, &a.time, a.id).cmp(&(&b.date, &b.time, b.id)));
    out
}

/// The plan to open by itself: today's that isn't long over, or the next one.
pub fn pick_plan(plans: &[PlanName], now: i64) -> Option<&PlanName> {
    const LONG_OVER_MS: i64 = 3 * 60 * 60 * 1000;
    plans.iter().find(|p| moment(&p.date, if p.time.is_empty() { "23:59" } else { &p.time }).is_some_and(|m| m + LONG_OVER_MS > now))
}

pub fn to_plan(name: &PlanName, items: &[Value], types: &[Value], people: BTreeMap<Station, Vec<String>>, now: i64) -> Plan {
    let kinds: HashMap<i64, String> = types.iter().filter_map(|t| Some((id(t, "id")?, text(t, "name")))).collect();
    let mut rows: Vec<&Value> = items.iter().collect();
    rows.sort_by_key(|i| i["order"].as_i64().unwrap_or(0));
    let mut clock = moment(&name.date, &name.time).unwrap_or(now);
    let mut out = vec![];
    for r in rows {
        let Some(item_id) = id(r, "id") else { continue };
        let song = r["type"] == "song";
        let seconds = id(r, "duration");
        // An item with no start time follows straight on from the one before.
        let planned_ms = moment(&name.date, &text(r, "time_start")).unwrap_or(clock);
        clock = planned_ms + seconds.unwrap_or(0) * 1000;
        let kind = id(r, "type_id").and_then(|t| kinds.get(&t).cloned()).filter(|k| !k.is_empty()).unwrap_or_else(|| if song { "Song".into() } else { String::new() });
        let list = |key: &str| r[key].as_array().cloned().unwrap_or_default();
        let mut names: Vec<String> = vec![];
        for p in list("people") {
            let n = text(&p, "first_name");
            if !n.is_empty() && !names.contains(&n) {
                names.push(n);
            }
        }
        let key = r["settings"]["key"].as_str().map(|k| format!("{k}{}", if r["settings"]["scale"] == "minor" { "m" } else { "" }));
        let after = crate::cues::is_after(&kind, &text(r, "name"));
        out.push(Item {
            id: item_id,
            name: Some(text(r, "name")).filter(|n| !n.is_empty()).unwrap_or_else(|| if song { "Song".into() } else { "Item".into() }),
            kind,
            seconds,
            planned_ms,
            comment: plain(r["comment"].as_str().unwrap_or_default()),
            people: names,
            notes: list("notes").iter().map(|n| (text(n, "name"), plain(n["note"].as_str().unwrap_or_default()))).filter(|(_, n)| !n.is_empty()).collect(),
            song_key: key,
            // A song is never a cue, even if nobody typed its length.
            cue: seconds.is_none() && !song,
            talk: false,
            cue_kind: String::new(),
            after,
        });
    }
    if out.iter().all(|i| i.cue) {
        out.iter_mut().for_each(|i| i.cue = false);
    }
    crate::plan_link::mark_sermon(&mut out);
    Plan { id: name.id, name: name.name.clone(), date: name.date.clone(), items: out, people, read_ms: now }
}

/// Which station a rota role, rota or ministry means. The names are the ones
/// the church's checklists in Destiny One are matched on, plus the two it lacks.
pub fn station_named(name: &str) -> Option<Station> {
    let n = name.trim().to_lowercase();
    Some(match n.as_str() {
        "tech lead" | "technical lead" | "production lead" | "tech team lead" => Station::Lead,
        "sound" | "sound desk" | "audio" => Station::Sound,
        "screen" | "screens" | "propresenter" => Station::Screen,
        "camera" | "cameras" | "live stream" | "livestream" => Station::Cameras,
        "lights" | "lighting" => Station::Lights,
        "photography" | "photographer" | "photographers" | "photos" => Station::Photography,
        _ => return None,
    })
}

pub struct Rota {
    pub dates: Vec<Value>,
    pub servings: Vec<Value>,
    pub rotas: Vec<Value>,
    pub ministries: Vec<Value>,
    pub roles: Vec<Value>,
}

/// First names by station for one day. Role names count first, then the rota's, then the ministry's.
pub fn people_on(date: &str, r: &Rota) -> BTreeMap<Station, Vec<String>> {
    let names = |rows: &[Value]| -> HashMap<i64, String> { rows.iter().filter_map(|v| Some((id(v, "id")?, text(v, "name")))).collect() };
    let (roles, ministries, rotas) = (names(&r.roles), names(&r.ministries), names(&r.rotas));
    let ministry_of: HashMap<i64, i64> = r.rotas.iter().filter_map(|v| Some((id(v, "id")?, id(v, "ministry_id")?))).collect();
    let today: Vec<i64> = r
        .dates
        .iter()
        .filter(|d| DateTime::parse_from_rfc3339(&text(d, "serving_at")).is_ok_and(|at| london_date(at.timestamp_millis()) == date))
        .filter_map(|d| id(d, "id"))
        .collect();
    let mut out: BTreeMap<Station, Vec<String>> = BTreeMap::new();
    for s in &r.servings {
        if s["status"] == "declined" || !id(s, "date_id").is_some_and(|d| today.contains(&d)) {
            continue;
        }
        let first = text(&s["person"], "first_name");
        let rota = id(s, "rota_id").unwrap_or_default();
        let mut stations: Vec<Station> = s["role_ids"].as_array().into_iter().flatten().filter_map(|v| station_named(roles.get(&v.as_i64()?)?)).collect();
        if stations.is_empty() {
            stations.extend(rotas.get(&rota).and_then(|n| station_named(n)).or_else(|| station_named(ministries.get(ministry_of.get(&rota)?)?)));
        }
        for st in stations {
            let row = out.entry(st).or_default();
            if !first.is_empty() && !row.contains(&first) {
                row.push(first.clone());
            }
        }
    }
    out
}

// ── The network half ────────────────────────────────────────────────────────

const API: &str = "https://api.churchsuite.com/v2";
const TOKEN_URL: &str = "https://login.churchsuite.com/oauth2/token";

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Keys {
    pub id: String,
    pub secret: String,
}

pub struct ChurchSuite {
    http: reqwest::Client,
    keys: Keys,
}

impl ChurchSuite {
    pub fn new(keys: Keys) -> Result<Self, String> {
        let http = reqwest::Client::builder().timeout(Duration::from_secs(10)).build().map_err(|e| e.to_string())?;
        Ok(Self { http, keys })
    }

    /// One token per module, so a missing scope only stops its own part.
    async fn token(&self, scope: &str) -> Result<String, String> {
        let res = self
            .http
            .post(TOKEN_URL)
            .basic_auth(&self.keys.id, Some(&self.keys.secret))
            .form(&[("grant_type", "client_credentials"), ("scope", scope)])
            .send()
            .await
            .map_err(|_| "Can't reach ChurchSuite. Check the internet.".to_string())?;
        let status = res.status();
        let body: Value = res.json().await.unwrap_or_default();
        if let (true, Some(t)) = (status.is_success(), body["access_token"].as_str()) {
            return Ok(t.to_string());
        }
        Err(match body["error"].as_str() {
            Some("invalid_client") => "ChurchSuite didn't accept the Client Identifier or the secret.".into(),
            Some("invalid_scope") => format!("The OAuth App in ChurchSuite isn't allowed {scope}."),
            _ if status.is_server_error() => "ChurchSuite is having trouble. Try again soon.".into(),
            _ => format!("ChurchSuite refused the connection ({}).", status.as_u16()),
        })
    }

    async fn list(&self, token: &str, path: &str, params: &[(String, String)]) -> Result<Vec<Value>, String> {
        let mut out = vec![];
        for page in 1..=8 {
            let res = self
                .http
                .get(format!("{API}{path}"))
                .bearer_auth(token)
                .query(params)
                .query(&[("per_page", "250".to_string()), ("page", page.to_string())])
                .send()
                .await
                .map_err(|_| "Can't reach ChurchSuite. Check the internet.".to_string())?;
            if !res.status().is_success() {
                return Err(format!("ChurchSuite wouldn't give us {path} ({}).", res.status().as_u16()));
            }
            let body: Value = res.json().await.map_err(|_| "ChurchSuite's answer made no sense.".to_string())?;
            let rows = body["data"].as_array().cloned().unwrap_or_default();
            let full = rows.len() == 250;
            out.extend(rows);
            if !full {
                break;
            }
        }
        Ok(out)
    }

    /// Published plans for the next two weeks, today's included.
    pub async fn plans(&self, now: i64) -> Result<Vec<PlanName>, String> {
        const DAY: i64 = 86_400_000;
        let token = self.token("planning.read").await?;
        let params = [("status", "published".to_string()), ("starts_after", london_date(now - DAY)), ("starts_before", london_date(now + 15 * DAY))].map(|(k, v)| (k.to_string(), v));
        let today = london_date(now);
        // "After" may or may not include the day itself, so ask wide and trim here.
        Ok(plan_names(&self.list(&token, "/planning/plans", &params).await?).into_iter().filter(|p| p.date >= today).collect())
    }

    /// The whole plan. The second value is why the names are missing, if they are:
    /// a rota that can't be read never stops the running order.
    pub async fn plan(&self, name: &PlanName, now: i64) -> Result<(Plan, Option<String>), String> {
        let token = self.token("planning.read").await?;
        let params = [("plan_ids[]".to_string(), name.id.to_string()), ("order_by".to_string(), "order:asc".to_string())];
        let items = self.list(&token, "/planning/plan_items", &params).await?;
        let types = self.list(&token, "/planning/types", &[]).await?;
        let (people, problem) = match self.rota(&name.date).await {
            Ok(r) => (people_on(&name.date, &r), None),
            Err(e) => (BTreeMap::new(), Some(e)),
        };
        Ok((to_plan(name, &items, &types, people, now), problem))
    }

    async fn rota(&self, date: &str) -> Result<Rota, String> {
        let day = NaiveDate::parse_from_str(date, "%Y-%m-%d").map_err(|e| e.to_string())?;
        let token = self.token("rotas.read").await?;
        let around = [("serving_after".to_string(), day.pred_opt().unwrap_or(day).to_string()), ("serving_before".to_string(), day.succ_opt().unwrap_or(day).to_string())];
        let dates = self.list(&token, "/rotas/dates", &around).await?;
        let ids = |rows: &[Value], key: &str, param: &str| -> Vec<(String, String)> {
            let mut v: Vec<i64> = rows.iter().filter_map(|r| id(r, key)).collect();
            v.sort_unstable();
            v.dedup();
            v.into_iter().map(|n| (param.to_string(), n.to_string())).collect()
        };
        if dates.is_empty() {
            return Ok(Rota { dates, servings: vec![], rotas: vec![], ministries: vec![], roles: vec![] });
        }
        let servings = self.list(&token, "/rotas/servings", &ids(&dates, "id", "date_ids[]")).await?;
        let rotas = self.list(&token, "/rotas/rotas", &ids(&dates, "rota_id", "rota_ids[]")).await?;
        let ministries = self.list(&token, "/rotas/ministries", &ids(&rotas, "ministry_id", "ids[]")).await?;
        let roles = self.list(&token, "/rotas/roles", &ids(&rotas, "ministry_id", "ministry_ids[]")).await?;
        Ok(Rota { dates, servings, rotas, ministries, roles })
    }
}

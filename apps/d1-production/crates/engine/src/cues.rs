//! The standard cues each station starts with, from section 3 of the scope.
//! They are a starting point: teams change them in the app.

use crate::model::{Cue, Station, StationCues};

fn set(sound: &str, screen: &str, cameras: &str, lights: &str, photo: &str, no_photos: bool) -> StationCues {
    let cue = |t: &str| Cue { text: t.into(), ..Default::default() };
    StationCues::from([
        (Station::Sound, cue(sound)),
        (Station::Screen, cue(screen)),
        (Station::Cameras, cue(cameras)),
        (Station::Lights, cue(lights)),
        (Station::Photography, Cue { text: photo.into(), no_photos, ..Default::default() }),
    ])
}

/// Whether a type is the sermon, whatever the church calls it.
pub fn is_talk(kind: &str) -> bool {
    let k = kind.to_lowercase();
    ["talk", "sermon", "preach", "message"].iter().any(|w| k.contains(w))
}

/// Packing up and the closing loop: in the plan, but after the service.
pub fn is_after(kind: &str, name: &str) -> bool {
    let post = |s: &str| {
        let s = s.trim().to_lowercase().replace('-', " ");
        s.starts_with("post service") || s.starts_with("after service") || s.starts_with("after the service")
    };
    post(kind) || post(name)
}

/// Cues for a type we haven't met before. Empty when we can't tell what it is:
/// a blank cue is honest, a guessed one could mute the wrong mic.
pub fn standard_for(kind: &str) -> StationCues {
    let k = kind.to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| k.contains(w));
    match k.as_str() {
        // From the church's own checklists: hall music up, house lights down
        // for the countdown, and both back up as people leave.
        "before the service" => return set("Music in the hall, mics muted", "Pre-service roll", "Start the stream 10 minutes before", "Pre-service look, house lights up", "People arriving", false),
        "countdown" => return set("Music out, countdown sound up", "Play the countdown", "Countdown on the stream", "House lights down", "The room filling up", false),
        "after the service" => return set("Music in the hall, mics muted", "Post-service roll", "End the stream and recording", "Post-service look, house lights up", "Coffee and conversation", false),
        "short talk" => return set("Speaker's mic on", "Holding slide", "Speaker", "Host", "Speaker", false),
        _ => {}
    }
    if is_talk(&k) {
        set("Preacher mic on", "Talk slides", "Preacher", "Sermon", "First 10 minutes", false)
    } else if has(&["song", "worship"]) {
        set("Band and vocals on", "Song words", "Lead singer, then wide", "Worship", "Singer, then the room", false)
    } else if has(&["video", "film"]) {
        set("Mics muted, video on", "Play the video", "Slides feed", "Video, stage dark", "Faces lit by the screen", false)
    } else if has(&["reading", "scripture", "bible"]) {
        set("Reader mic on", "Bible verses", "Reader", "Reader", "Reader", false)
    } else if has(&["prayer", "pray"]) {
        set("Prayer mic on", "Holding slide", "Wide", "Soft", "No photos", true)
    } else if k == "mc" || has(&["host", "welcome"]) {
        set("Host mic on", "Name or holding slide", "Host, waist up", "Host", "Host", false)
    } else {
        StationCues::new()
    }
}

/// What an item's usual cues are kept under.
pub fn cue_kind(kind: &str, name: &str, sermon: bool) -> String {
    let n = name.trim().to_lowercase();
    if is_after(kind, name) {
        "After the service".into()
    } else if n.starts_with("countdown") {
        "Countdown".into()
    } else if n.replace('-', " ").starts_with("pre service") {
        "Before the service".into()
    } else if is_talk(kind) && !sermon {
        "Short talk".into()
    } else {
        kind.to_string()
    }
}

/// The tech team's lists from Destiny One, as they were on 2026-12-17, less
/// the online chat and Moments lines: a separate online host does those now.
/// Tech Lead and Photography have none yet, so they start empty.
pub fn usual_checklists() -> std::collections::BTreeMap<Station, crate::model::Checklist> {
    serde_json::from_str(include_str!("checklists.json")).expect("checklists.json is checked by a test")
}

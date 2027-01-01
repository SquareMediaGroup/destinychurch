//! Real computers (well, real sockets) on this machine. Names are made up.

use std::net::{IpAddr, Ipv4Addr};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use d1p_engine::booth::Command;
use d1p_engine::churchsuite::Keys;
use d1p_engine::model::*;
use d1p_engine::node::*;
use d1p_engine::wire::*;
use futures_util::{SinkExt, StreamExt};
use tokio_tungstenite::tungstenite::{client::IntoClientRequest, Message as Out};

#[derive(Default)]
struct TestVault(Mutex<Option<Keys>>);
impl Vault for TestVault {
    fn read(&self) -> Option<Keys> {
        self.0.lock().unwrap().clone()
    }
    fn write(&self, k: Option<&Keys>) -> Result<(), String> {
        *self.0.lock().unwrap() = k.cloned();
        Ok(())
    }
}

fn folder() -> PathBuf {
    std::env::temp_dir().join(format!("d1p-{}", random_hex(6)))
}
fn open(name: &str, port: u16, dir: PathBuf) -> (Arc<Node>, tokio::task::JoinHandle<()>) {
    let n = Node::new(Config {
        dir,
        computer: name.into(),
        port,
        beacon_port: None,
        assets: Arc::new(|p| (p == "phone.html").then(|| ("text/html".into(), b"page".to_vec()))),
        vault: Arc::new(TestVault::default()),
    });
    let t = tokio::spawn(n.clone().run());
    (n, t)
}
fn port() -> u16 {
    std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port()
}
async fn until(what: &str, f: impl Fn() -> bool) {
    for _ in 0..400 {
        if f() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    panic!("never happened: {what}");
}
fn plan() -> Plan {
    let item = |id: i64, name: &str, kind: &str| Item { id, name: name.into(), kind: kind.into(), seconds: Some(300), people: vec!["Ann".into()], comment: "Private note".into(), ..Default::default() };
    Plan { id: 1, name: "Sunday".into(), date: "2027-01-03".into(), items: vec![item(1, "Welcome", "MC"), item(2, "Song one", "Song"), item(3, "Prayer", "Prayers")], ..Default::default() }
}
async fn pair(clock: &Arc<Node>, other: &Arc<Node>, port: u16, station: Station) {
    clock.new_code().unwrap();
    let code = clock.view().code.unwrap().code;
    other.join(&format!("127.0.0.1:{port}"), &code).await.unwrap();
    other.set_me(Some(station), "Bea").unwrap();
    until("joined", || other.view().link.up && clock.view().booth.devices.iter().any(|d| d.station == Some(station) && d.online)).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_booth_from_setup_to_take_over() {
    let (p1, p2, p3) = (port(), port(), port());
    let (d1, d2) = (folder(), folder());
    // On a runtime of its own, so it can be killed outright.
    let lead_mac = tokio::runtime::Runtime::new().unwrap();
    let (lead, _l) = {
        let _inside = lead_mac.enter();
        open("Lead Mac", p1, d1.clone())
    };
    let (screen, _s) = open("Screen Mac", p2, d2.clone());
    let (sound, _o) = open("Sound Mac", p3, folder());

    lead.start_booth().unwrap();
    lead.take_plan(plan()).unwrap();
    until("listening", || std::net::TcpStream::connect(("127.0.0.1", p1)).is_ok()).await;

    // Codes: wrong ones are refused, and five wrong ones kill it.
    assert!(screen.join(&format!("127.0.0.1:{p1}"), "123456").await.is_err(), "no code made yet");
    lead.new_code().unwrap();
    let code = lead.view().code.unwrap().code;
    let wrong = if code == "000000" { "111111" } else { "000000" };
    for _ in 0..5 {
        assert!(screen.join(&format!("127.0.0.1:{p1}"), wrong).await.is_err());
    }
    assert!(lead.view().code.is_none());
    assert!(screen.join(&format!("127.0.0.1:{p1}"), &code).await.is_err(), "the right code is dead too");

    pair(&lead, &screen, p1, Station::Screen).await;
    assert!(lead.view().code.is_none(), "a code works once");
    pair(&lead, &sound, p1, Station::Sound).await;

    // Go reaches everyone.
    lead.act(Command::Go { from: None }).await.unwrap();
    until("go arrives", || [&screen, &sound].iter().all(|n| n.view().booth.at.item_id == Some(1))).await;

    // A station speaks for itself and nobody else, and never has Go.
    sound.act(Command::Ready { station: Station::Sound, state: Some(Ready::Yes) }).await.unwrap();
    until("ready arrives", || lead.view().booth.ready.get(&Station::Sound) == Some(&Ready::Yes)).await;
    assert!(sound.act(Command::Ready { station: Station::Lights, state: Some(Ready::Yes) }).await.is_err());
    assert!(sound.act(Command::Go { from: Some(1) }).await.is_err());
    assert!(sound.set_me(Some(Station::Lead), "").is_err());

    // A cue, a look's colour and a sermon choice for single items all arrive.
    let cue = Cue { text: "Two vocals".into(), ..Default::default() };
    lead.act(Command::SetCue { item_id: 2, station: Station::Sound, cue: Some(cue.clone()) }).await.unwrap();
    lead.act(Command::TalkLength { item_id: 3, choice: TalkLength::OnTime }).await.unwrap();
    lead.act(Command::LookColour { look: "Blue".into(), colour: 3 }).await.unwrap();
    until("single items arrive", || [&screen, &sound].iter().all(|n| n.view().booth == lead.view().booth)).await;
    assert_eq!(sound.view().booth.cues.this_plan[&2][&Station::Sound], cue);

    // Nobody takes over while the clock answers.
    assert!(screen.take_over().is_err());
    assert!(!screen.view().can_take_over);

    // The Tech Lead's Mac dies.
    lead_mac.shutdown_background();
    drop(lead);
    until("screen notices", || screen.view().can_take_over).await;
    assert!(sound.take_over().is_err(), "only the Screen computer");
    assert!(sound.act(Command::SeenCall { station: Station::Sound }).await.is_err());
    let before = screen.view().booth.at;
    screen.take_over().unwrap();
    let after = screen.view().booth;
    assert_eq!(after.at.item_id, before.item_id);
    assert!((after.at.started_ms - before.started_ms).abs() < 100, "the clock carries on");

    // Sound hears the new clock and follows it without being set up again.
    let beacon = |n: &Arc<Node>, key_from: &PathBuf, port: u16| {
        let me: serde_json::Value = serde_json::from_slice(&std::fs::read(key_from.join("computer.json")).unwrap()).unwrap();
        let key = me["key"].as_str().unwrap().to_string();
        let mut b = Beacon { d1p: 1, booth: booth_id(&key), device: n.view().device, name: "Screen Mac".into(), term: n.view().booth.term, port, sign: String::new() };
        b.sign = sign(&key, &b.words());
        b
    };
    let b = beacon(&screen, &d1, p2);
    sound.heard_clock(b.clone(), IpAddr::V4(Ipv4Addr::LOCALHOST));
    until("sound follows screen", || sound.view().link.up).await;
    screen.act(Command::Go { from: Some(1) }).await.unwrap();
    until("go arrives again", || sound.view().booth.at.item_id == Some(2)).await;

    // The old Mac comes back believing it has Go. It gives way.
    let (old, _t) = open("Lead Mac", p1, d1);
    assert_eq!(old.view().role, Role::Clock);
    let mut forged = b.clone();
    forged.term += 50;
    old.heard_clock(forged, IpAddr::V4(Ipv4Addr::LOCALHOST));
    assert_eq!(old.view().role, Role::Clock, "a forged call changes nothing");
    old.heard_clock(b, IpAddr::V4(Ipv4Addr::LOCALHOST));
    until("old lead follows", || old.view().role == Role::Follow && old.view().booth.at.item_id == Some(2)).await;

    // And is handed the clock back, with everyone following it again.
    assert!(sound.hand_over("x").is_err(), "only the clock can give itself away");
    assert!(screen.hand_over(&screen.view().device).is_err());
    until("old lead is here", || screen.view().booth.devices.iter().any(|d| d.id == old.view().device && d.online)).await;
    screen.hand_over(&old.view().device).unwrap();
    until("old lead has the clock", || old.view().role == Role::Clock && screen.view().role == Role::Follow).await;
    assert_eq!(old.view().station, Some(Station::Lead));
    assert_eq!(screen.view().station, Some(Station::Screen));
    until("screen follows", || screen.view().link.up).await;
    let back = beacon(&old, &d2, p1);
    sound.heard_clock(back, IpAddr::V4(Ipv4Addr::LOCALHOST));
    until("sound follows too", || sound.view().link.up && sound.view().booth.term == old.view().booth.term).await;
    old.act(Command::Go { from: Some(2) }).await.unwrap();
    until("go reaches both", || [&screen, &sound].iter().all(|n| n.view().booth.at.item_id == Some(3))).await;
}

type Sock = tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>;
async fn browser(port: u16, origin: &str) -> Sock {
    let mut r = format!("ws://127.0.0.1:{port}/ws").into_client_request().unwrap();
    r.headers_mut().insert("origin", origin.parse().unwrap());
    tokio_tungstenite::connect_async(r).await.unwrap().0
}
async fn tell(s: &mut Sock, m: ToClock) {
    s.send(Out::text(serde_json::to_string(&m).unwrap())).await.unwrap();
}
/// The next thing said that isn't a heartbeat. None when hung up on.
async fn hear(s: &mut Sock) -> Option<FromClock> {
    loop {
        let m = tokio::time::timeout(Duration::from_secs(4), s.next()).await.expect("silence")?.ok()?;
        if !m.is_text() {
            continue;
        }
        match serde_json::from_str(m.to_text().unwrap()).unwrap() {
            FromClock::Beat { .. } | FromClock::Hello { .. } => {}
            m => return Some(m),
        }
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn phones_need_a_yes_and_see_very_little() {
    let p = port();
    let (lead, _t) = open("Lead Mac", p, folder());
    lead.start_booth().unwrap();
    lead.take_plan(plan()).unwrap();
    until("listening", || std::net::TcpStream::connect(("127.0.0.1", p)).is_ok()).await;
    let home = format!("http://127.0.0.1:{p}");
    let phone = |pass: Option<String>| ToClock::Phone { name: "Cy".into(), pass };

    // Another website open in someone's browser gets nowhere.
    let mut other = browser(p, "https://example.com").await;
    tell(&mut other, phone(None)).await;
    assert!(hear(&mut other).await.is_none());
    assert!(lead.view().waiting.is_empty());
    // Nor can a web page try setup codes.
    lead.new_code().unwrap();
    let mut pairing = browser(p, &home).await;
    tell(&mut pairing, ToClock::Join { code: lead.view().code.unwrap().code }).await;
    assert!(hear(&mut pairing).await.is_none());

    // No means no.
    let mut s = browser(p, &home).await;
    tell(&mut s, phone(None)).await;
    let Some(FromClock::Wait { number }) = hear(&mut s).await else { panic!() };
    assert_eq!(lead.view().waiting[0].name, "Cy");
    lead.answer_phone(&number, false).unwrap();
    assert!(matches!(hear(&mut s).await, Some(FromClock::No { .. })));

    let mut s = browser(p, &home).await;
    tell(&mut s, phone(None)).await;
    let Some(FromClock::Wait { number }) = hear(&mut s).await else { panic!() };
    lead.answer_phone(&number, true).unwrap();
    let Some(FromClock::PhoneIn { pass }) = hear(&mut s).await else { panic!() };
    let Some(FromClock::PhoneState { view, .. }) = hear(&mut s).await else { panic!() };
    let seen = serde_json::to_string(&view).unwrap();
    assert!(seen.contains("Welcome"));
    assert!(!seen.contains("Ann") && !seen.contains("Private note"), "no names or comments on a phone");

    // No photos during prayers.
    lead.act(Command::Jump { item_id: 3 }).await.unwrap();
    loop {
        if let Some(FromClock::PhoneState { view, .. }) = hear(&mut s).await {
            if view.now.is_some() {
                assert!(view.no_photos);
                break;
            }
        }
    }
    // A phone never has Go.
    tell(&mut s, ToClock::Do { id: 9, cmd: Command::Go { from: Some(3) } }).await;
    loop {
        if let Some(FromClock::Done { id: 9, error }) = hear(&mut s).await {
            assert!(error.is_some());
            break;
        }
    }
    // The pass brings it straight back, and taking it off the booth ends it.
    drop(s);
    let mut s = browser(p, &home).await;
    tell(&mut s, phone(Some(pass.clone()))).await;
    assert!(matches!(hear(&mut s).await, Some(FromClock::PhoneState { .. })));
    let id = lead.view().phones[0].0.clone();
    lead.remove_phone(&id).unwrap();
    while let Some(m) = hear(&mut s).await {
        if matches!(m, FromClock::No { .. }) {
            return;
        }
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn a_stranger_cannot_follow_or_pose_as_the_clock() {
    let (p1, p2) = (port(), port());
    let (lead, _a) = open("Lead Mac", p1, folder());
    lead.start_booth().unwrap();
    lead.take_plan(plan()).unwrap();
    until("listening", || std::net::TcpStream::connect(("127.0.0.1", p1)).is_ok()).await;
    let (mut s, _) = tokio_tungstenite::connect_async(format!("ws://127.0.0.1:{p1}/ws")).await.unwrap();
    tell(&mut s, ToClock::Enter { device: "x".into(), name: "x".into(), station: None, person: String::new(), port: 1, nonce: "n".into(), proof: sign("guess", "enter|n|x") }).await;
    assert!(matches!(hear(&mut s).await, Some(FromClock::No { .. })));

    // A real computer pointed at somebody else's booth takes nothing from it.
    let (sound, _b) = open("Sound Mac", port(), folder());
    pair(&lead, &sound, p1, Station::Sound).await;
    let (other, _c) = open("Other Mac", p2, folder());
    other.start_booth().unwrap();
    let key = "not the booth key";
    let mut b = Beacon { d1p: 1, booth: booth_id(key), device: other.view().device, name: "Other".into(), term: 99, port: p2, sign: String::new() };
    b.sign = sign(key, &b.words());
    sound.heard_clock(b, IpAddr::V4(Ipv4Addr::LOCALHOST));
    assert!(sound.view().found.is_empty());
    assert!(sound.view().link.up);
}

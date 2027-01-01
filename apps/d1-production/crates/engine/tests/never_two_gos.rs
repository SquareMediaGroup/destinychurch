//! The ways a service could be lost, or two computers end up with Go. Each was
//! first made to happen by a reviewer (2027-01-01); none may come back.

mod common;

use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use common::*;
use d1p_engine::booth::Command;
use d1p_engine::model::*;
use d1p_engine::node::*;
use d1p_engine::wire::*;
use futures_util::{SinkExt, StreamExt};
use tokio::runtime::Runtime;
use tokio_tungstenite::tungstenite::Message as Out;

fn key_of(d: &Path) -> String {
    let me: serde_json::Value = serde_json::from_slice(&std::fs::read(d.join("computer.json")).unwrap()).unwrap();
    me["key"].as_str().unwrap().into()
}
async fn up(p: u16) {
    until("listening", || std::net::TcpStream::connect(("127.0.0.1", p)).is_ok()).await
}
/// A Tech Lead's computer that can be killed outright.
struct Mac(Runtime, Arc<Node>);
fn mac(name: &str, port: u16, dir: std::path::PathBuf) -> Mac {
    let rt = Runtime::new().unwrap();
    let n = {
        let _in = rt.enter();
        open(name, port, dir).0
    };
    Mac(rt, n)
}
impl Mac {
    fn die(self) {
        self.1.flush();
        self.0.shutdown_background();
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn a_damaged_file_never_wipes_the_booth() {
    let (p1, p2, d1) = (port(), port(), folder());
    let lead = mac("Lead", p1, d1.clone());
    let (screen, _s) = open("Screen", p2, folder());
    lead.1.start_booth().unwrap();
    lead.1.take_plan(plan()).unwrap();
    up(p1).await;
    pair(&lead.1, &screen, p1, Station::Screen).await;
    lead.1.act(Command::Go { from: None }).await.unwrap();
    until("go", || screen.view().booth.at.item_id == Some(1)).await;
    lead.die();
    until("down", || !screen.view().link.up).await;

    std::fs::write(d1.join("booth.json"), b"{\"booth\": {\"rev\": 4, \"pl").unwrap();
    let (old, _o) = open("Lead", p1, d1.clone());
    assert_eq!(old.view().role, Role::Follow, "steps back instead of handing out nothing");
    assert!(old.view().link.problem.unwrap().contains("damaged"));
    assert!(std::fs::read_dir(&d1).unwrap().any(|f| f.unwrap().file_name().to_string_lossy().contains("damaged")), "kept, not overwritten");
    tokio::time::sleep(Duration::from_secs(2)).await;
    assert_eq!(screen.view().booth.at.item_id, Some(1), "the good copy is untouched");
    // Either a person has Screen take over, and the old one follows it...
    screen.take_over().unwrap();
    until("old one follows", || old.view().link.up && old.view().booth.at.item_id == Some(1)).await;
}

#[test]
fn a_file_from_an_older_version_still_opens() {
    let d = folder();
    std::fs::create_dir_all(&d).unwrap();
    std::fs::write(d.join("computer.json"), r#"{"device":"a","role":"clock","key":"k","station":"lead","person":"","address":null,"chosen_plan":null}"#).unwrap();
    std::fs::write(d.join("booth.json"), r#"{"booth":{"term":3,"plan":{"id":1,"name":"Sunday","items":[{"id":1,"name":"A"}]},"at":{"phase":"running","item_id":1}},"phones":[]}"#).unwrap();
    let rt = Runtime::new().unwrap();
    let _in = rt.enter();
    let v = open("Lead", port(), d).0.view();
    assert_eq!((v.role, v.booth.at.item_id, v.booth.plan.unwrap().name.as_str()), (Role::Clock, Some(1), "Sunday"));
}

#[tokio::test(flavor = "multi_thread")]
async fn the_old_clock_gives_way_without_broadcasts() {
    // These computers never call out on the network at all.
    let (p, a, d) = (port(), port(), folder());
    let lead = mac("Lead", p, d.clone());
    let (screen, _s) = open("Screen", a, folder());
    lead.1.start_booth().unwrap();
    lead.1.take_plan(plan()).unwrap();
    up(p).await;
    pair(&lead.1, &screen, p, Station::Screen).await;
    until("stand-in tested", || lead.1.view().stand_in_ready == Some(true)).await;
    lead.die();
    until("down", || screen.view().can_take_over).await;
    screen.take_over().unwrap();
    let (old, _o) = open("Lead", p, d);
    until("old lead finds out", || old.view().role == Role::Follow).await;
    until("and follows", || old.view().link.up).await;
    assert!(old.act(Command::Go { from: None }).await.is_err());
    screen.act(Command::Go { from: None }).await.unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn two_that_take_over_at_once_settle_it() {
    let (p, a, b) = (port(), port(), port());
    let lead = mac("Lead", p, folder());
    let ((x, _x), (y, _y)) = (open("One", a, folder()), open("Two", b, folder()));
    lead.1.start_booth().unwrap();
    lead.1.take_plan(plan()).unwrap();
    up(p).await;
    pair(&lead.1, &x, p, Station::Screen).await;
    pair(&lead.1, &y, p, Station::Screen).await;
    until("know of each other", || [&x, &y].iter().all(|n| n.view().booth.devices.len() == 3)).await;
    lead.die();
    until("both may", || x.view().can_take_over && y.view().can_take_over).await;
    x.take_over().unwrap();
    y.take_over().unwrap();
    until("one Go", || (x.view().role == Role::Clock) != (y.view().role == Role::Clock)).await;
    tokio::time::sleep(Duration::from_secs(4)).await;
    assert!((x.view().role == Role::Clock) != (y.view().role == Role::Clock), "and it stays settled");
}

#[tokio::test(flavor = "multi_thread")]
async fn go_is_never_given_to_a_computer_that_has_gone_quiet() {
    let (p, d) = (port(), folder());
    let (lead, _l) = open("Lead", p, d.clone());
    lead.start_booth().unwrap();
    lead.take_plan(plan()).unwrap();
    lead.flush();
    up(p).await;
    let key = key_of(&d);
    // Asleep: its socket stays open and it says nothing.
    let (mut s, _) = tokio_tungstenite::connect_async(format!("ws://127.0.0.1:{p}/ws")).await.unwrap();
    let nonce = loop {
        if let Ok(FromClock::Hello { nonce, clock }) = serde_json::from_str(s.next().await.unwrap().unwrap().to_text().unwrap()) {
            assert!(clock.is_some_and(|c| signed(&key, &c.words(), &c.sign)));
            break nonce;
        }
    };
    let enter = ToClock::Enter { device: "ghost".into(), name: "Ghost".into(), station: Some(Station::Sound), person: String::new(), port: 1, nonce: "n".into(), proof: sign(&key, &format!("enter|{nonce}|ghost")) };
    s.send(Out::text(serde_json::to_string(&enter).unwrap())).await.unwrap();
    let here = || lead.view().booth.devices.iter().any(|d| d.id == "ghost" && d.online);
    until("seen", here).await;
    assert!(lead.hand_over("ghost").await.is_err());
    assert_eq!((lead.view().role, lead.view().station), (Role::Clock, Some(Station::Lead)));
    lead.act(Command::Go { from: None }).await.unwrap();
    until("noticed", || !here()).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn a_former_clock_can_be_told_to_run_again() {
    let (p, a) = (port(), port());
    let (lead, _l) = open("Lead", p, folder());
    lead.start_booth().unwrap();
    lead.take_plan(plan()).unwrap();
    up(p).await;
    let sound = mac("Sound", a, folder());
    pair(&lead, &sound.1, p, Station::Sound).await;
    let id = sound.1.view().device;
    lead.hand_over(&id).await.unwrap();
    until("sound has it", || sound.1.view().role == Role::Clock).await;
    until("lead follows", || lead.view().link.up).await;
    sound.die();
    until("lead may", || lead.view().can_take_over).await;
    lead.take_over().unwrap();
    assert_eq!(lead.view().booth.plan.unwrap().items.len(), 3);
}

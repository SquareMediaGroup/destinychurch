//! Real computers on this machine, for the tests.
#![allow(dead_code)]

use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use d1p_engine::churchsuite::Keys;
use d1p_engine::model::*;
use d1p_engine::node::*;
use d1p_engine::wire::*;

#[derive(Default)]
pub struct TestVault(Mutex<Option<Keys>>);
impl Vault for TestVault {
    fn read(&self) -> Option<Keys> {
        self.0.lock().unwrap().clone()
    }
    fn write(&self, k: Option<&Keys>) -> Result<(), String> {
        *self.0.lock().unwrap() = k.cloned();
        Ok(())
    }
}

pub fn folder() -> PathBuf {
    std::env::temp_dir().join(format!("d1p-{}", random_hex(6)))
}
pub fn open(name: &str, port: u16, dir: PathBuf) -> (Arc<Node>, tokio::task::JoinHandle<()>) {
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
pub fn port() -> u16 {
    std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port()
}
pub async fn until(what: &str, f: impl Fn() -> bool) {
    for _ in 0..400 {
        if f() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    panic!("never happened: {what}");
}
pub fn plan() -> Plan {
    let item = |id: i64, name: &str, kind: &str| Item { id, name: name.into(), kind: kind.into(), cue_kind: kind.into(), seconds: Some(300), people: vec!["Ann".into()], comment: "Private note".into(), ..Default::default() };
    Plan { id: 1, name: "Sunday".into(), date: "2027-01-03".into(), items: vec![item(1, "Welcome", "MC"), item(2, "Song one", "Song"), item(3, "Prayer", "Prayers")], ..Default::default() }
}
pub async fn pair(clock: &Arc<Node>, other: &Arc<Node>, port: u16, station: Station) {
    clock.new_code().unwrap();
    let code = clock.view().code.unwrap().code;
    other.join(&format!("127.0.0.1:{port}"), &code).await.unwrap();
    other.set_me(Some(station), "Bea").unwrap();
    until("joined", || other.view().link.up && clock.view().booth.devices.iter().any(|d| d.station == Some(station) && d.online)).await;
}


//! One computer in the booth. It either runs the clock (the Tech Lead's) or
//! follows the one that does, keeping a full copy so it can carry on alone.

use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use axum::extract::ws::{Message as Ws, WebSocket, WebSocketUpgrade};
use axum::extract::{ConnectInfo, Path as UrlPath, State as Shared};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use rand::Rng;
use serde::{Deserialize, Serialize};
use tokio::sync::{mpsc, oneshot, watch};
use tokio::time::{interval, sleep, timeout, MissedTickBehavior};
use tokio_tungstenite::tungstenite::Message as Out;

use crate::booth::Command;
use crate::churchsuite::{london_date, pick_plan, ChurchSuite, Keys, PlanName};
use crate::model::*;
use crate::plan_link::{self, PlanLink};
use crate::wire::*;
use crate::{now_ms, store};

pub const PORT: u16 = 47810;
pub const BEACON_PORT: u16 = 47811;
const CODE_MS: i64 = 10 * 60 * 1000;
const CODE_TRIES: u8 = 5;
const MAX_WAITING: usize = 8;
const QUIET: Duration = Duration::from_secs(4);
const PLAN_EVERY: Duration = Duration::from_secs(5 * 60);

/// Files the phone page is made of: path in, (type, bytes) out.
pub type Assets = Arc<dyn Fn(&str) -> Option<(String, Vec<u8>)> + Send + Sync>;

/// Where the ChurchSuite keys live: the Mac's keychain or Windows' credentials.
pub trait Vault: Send + Sync {
    fn read(&self) -> Option<Keys>;
    fn write(&self, keys: Option<&Keys>) -> Result<(), String>;
}

pub struct Config {
    pub dir: PathBuf,
    pub computer: String,
    pub port: u16,
    /// None turns off calling out on the network (tests).
    pub beacon_port: Option<u16>,
    pub assets: Assets,
    pub vault: Arc<dyn Vault>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    /// Not part of a booth yet.
    #[default]
    New,
    Clock,
    Follow,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Me {
    device: String,
    role: Role,
    key: Option<String>,
    station: Option<Station>,
    person: String,
    address: Option<String>,
    chosen_plan: Option<i64>,
    #[serde(default)]
    link: Option<String>,
    #[serde(default)]
    churchsuite: bool,
}

#[derive(Default, Serialize, Deserialize)]
struct Saved {
    booth: Booth,
    phones: Vec<PhonePass>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Code {
    pub code: String,
    pub until_ms: i64,
    #[serde(skip)]
    wrong: u8,
}

#[derive(Debug, Clone, Serialize)]
pub struct Waiting {
    pub number: String,
    pub name: String,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Link {
    pub up: bool,
    /// Since when it has been up, or down.
    pub since_ms: i64,
    pub problem: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Source {
    pub connected: bool,
    /// The plan page last opened, if that is where the plan came from.
    pub link: Option<String>,
    pub reading: bool,
    pub read_ms: Option<i64>,
    pub problem: Option<String>,
    /// The plan was read but the names weren't.
    pub rota_problem: Option<String>,
    pub plans: Vec<PlanName>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Found {
    pub name: String,
    pub address: String,
}

/// What this computer's own window shows.
#[derive(Debug, Clone, Serialize)]
pub struct View {
    pub role: Role,
    pub device: String,
    pub computer: String,
    pub station: Option<Station>,
    pub person: String,
    pub booth: Booth,
    /// Add to this computer's time to get the clock's time.
    pub offset_ms: i64,
    pub link: Link,
    pub code: Option<Code>,
    pub waiting: Vec<Waiting>,
    pub phones: Vec<(String, String)>,
    pub address: Option<String>,
    pub source: Source,
    pub found: Vec<Found>,
    pub can_take_over: bool,
}

struct WaitingPhone {
    number: String,
    name: String,
    answer: oneshot::Sender<bool>,
}

type Reply = oneshot::Sender<Result<(), String>>;

struct Inner {
    me: Me,
    booth: Booth,
    phones: Vec<PhonePass>,
    code: Option<Code>,
    waiting: Vec<WaitingPhone>,
    link: Link,
    offset_ms: i64,
    source: Source,
    /// Clocks heard on the network, by device.
    heard: HashMap<String, (Beacon, String, i64)>,
    /// Commands on their way to the clock.
    to_clock: Option<mpsc::UnboundedSender<(Command, Reply)>>,
    /// The computer about to be given the clock.
    hand_to: Option<String>,
    /// Open connections by device: a phone may have two tabs.
    open: HashMap<String, usize>,
}

pub struct Node {
    cfg: Config,
    inner: Mutex<Inner>,
    /// Ticks on every change.
    changed: watch::Sender<u64>,
    /// Ticks when this computer starts or stops running the clock.
    turn: watch::Sender<u64>,
    refresh: tokio::sync::Notify,
}

fn no<T>(why: &str) -> Result<T, String> {
    Err(why.into())
}

/// This computer's address on the booth network, for the phones' link.
fn my_ip() -> Option<Ipv4Addr> {
    let mut all: Vec<Ipv4Addr> = if_addrs::get_if_addrs()
        .ok()?
        .into_iter()
        .filter_map(|i| match i.ip() {
            IpAddr::V4(ip) if ip.is_private() => Some(ip),
            _ => None,
        })
        .collect();
    // Home and office ranges before the 172.16 ones that virtual machines use.
    all.sort_by_key(|ip| (ip.octets()[0] == 172, *ip));
    all.first().copied()
}

impl Node {
    pub fn new(cfg: Config) -> Arc<Node> {
        let mut me: Me = store::load(&cfg.dir.join("computer.json")).unwrap_or_default();
        if me.device.is_empty() {
            me.device = random_hex(8);
        }
        let saved: Saved = store::load(&cfg.dir.join("booth.json")).unwrap_or_default();
        let mut booth = saved.booth;
        booth.devices.iter_mut().for_each(|d| d.online = false);
        let source = Source { connected: me.churchsuite, link: me.link.clone(), read_ms: booth.plan.as_ref().map(|p| p.read_ms), ..Default::default() };
        let node = Node {
            inner: Mutex::new(Inner {
                booth,
                phones: saved.phones,
                code: None,
                waiting: vec![],
                link: Link { since_ms: now_ms(), ..Default::default() },
                offset_ms: 0,
                source,
                heard: HashMap::new(),
                to_clock: None,
                hand_to: None,
                open: HashMap::new(),
                me,
            }),
            cfg,
            changed: watch::channel(0).0,
            turn: watch::channel(0).0,
            refresh: tokio::sync::Notify::new(),
        };
        node.save_me(&node.lock());
        Arc::new(node)
    }

    /// Runs until the app closes.
    pub async fn run(self: Arc<Self>) {
        if let Some(port) = self.cfg.beacon_port {
            tokio::spawn(self.clone().listen_for_clocks(port));
        }
        let mut turn = self.turn.subscribe();
        loop {
            // Both under one lock, as every change of turn is made under it:
            // otherwise a change landing in between starts the clock twice.
            let role = {
                let i = self.lock();
                turn.borrow_and_update();
                i.me.role
            };
            tokio::select! {
                _ = turn.changed() => {}
                _ = async {
                    match role {
                        Role::New => std::future::pending().await,
                        Role::Clock => self.clone().run_clock().await,
                        Role::Follow => self.clone().run_follow().await,
                    }
                } => {}
            }
        }
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn save_me(&self, i: &Inner) {
        if let Err(e) = store::save(&self.cfg.dir.join("computer.json"), &i.me) {
            eprintln!("⚠️ {e}");
        }
    }

    fn save_booth(&self, i: &Inner) {
        #[derive(Serialize)]
        struct Ref<'a> {
            booth: &'a Booth,
            phones: &'a [PhonePass],
        }
        if let Err(e) = store::save(&self.cfg.dir.join("booth.json"), &Ref { booth: &i.booth, phones: &i.phones }) {
            eprintln!("⚠️ {e}");
        }
    }

    fn tell(&self) {
        self.changed.send_modify(|n| *n += 1);
    }

    /// Something the whole booth shares changed, on the clock.
    fn shared_change(&self, i: &mut Inner) {
        i.booth.rev += 1;
        self.save_booth(i);
        self.tell();
    }

    pub fn changes(&self) -> watch::Receiver<u64> {
        self.changed.subscribe()
    }

    pub fn view(&self) -> View {
        let i = self.lock();
        let now = now_ms();
        let clock = i.me.role == Role::Clock;
        View {
            role: i.me.role,
            device: i.me.device.clone(),
            computer: self.cfg.computer.clone(),
            station: i.me.station,
            person: i.me.person.clone(),
            booth: i.booth.clone(),
            offset_ms: i.offset_ms,
            link: i.link.clone(),
            code: i.code.clone().filter(|c| clock && c.until_ms > now),
            waiting: i.waiting.iter().map(|w| Waiting { number: w.number.clone(), name: w.name.clone() }).collect(),
            phones: if clock { i.phones.iter().map(|p| (p.id.clone(), p.name.clone())).collect() } else { vec![] },
            address: if clock { my_ip().map(|ip| format!("{ip}:{}", self.cfg.port)) } else { None },
            source: i.source.clone(),
            found: i.heard.values().filter(|(_, _, at)| now - at < 10_000).map(|(b, a, _)| Found { name: b.name.clone(), address: a.clone() }).collect(),
            can_take_over: Self::may_take_over(&i).is_ok(),
        }
    }

    // ── What this computer's own window asks for ────────────────────────────

    /// The first computer: makes the booth and runs its clock.
    pub fn start_booth(&self) -> Result<(), String> {
        let mut i = self.lock();
        if i.me.role != Role::New {
            return no("This computer is already part of a booth.");
        }
        i.me.key = Some(random_hex(32));
        i.me.role = Role::Clock;
        i.me.station = Some(Station::Lead);
        i.booth.term += 1;
        i.booth.bsl = true; // Most Sundays have a BSL interpreter.
        self.save_me(&i);
        self.shared_change(&mut i);
        self.turn.send_modify(|n| *n += 1);
        Ok(())
    }

    /// Every other computer: swaps the setup code for the booth key, once.
    pub async fn join(&self, address: &str, code: &str) -> Result<(), String> {
        if self.lock().me.role != Role::New {
            return no("This computer is already part of a booth.");
        }
        let address = with_port(address)?;
        let (mut ws, _) = timeout(Duration::from_secs(5), tokio_tungstenite::connect_async(format!("ws://{address}/ws")))
            .await
            .map_err(|_| "No answer from that computer.")?
            .map_err(|_| "No answer from that computer. Check both are on the booth network.")?;
        let join = ToClock::Join { code: code.chars().filter(char::is_ascii_digit).collect() };
        ws.send(Out::text(serde_json::to_string(&join).unwrap_or_default())).await.map_err(|e| e.to_string())?;
        let key = timeout(Duration::from_secs(5), async {
            while let Some(Ok(m)) = ws.next().await {
                match m.to_text().ok().and_then(|t| serde_json::from_str(t).ok()) {
                    Some(FromClock::Key { key }) => return Ok(key),
                    Some(FromClock::No { why }) => return Err(why),
                    _ => {}
                }
            }
            no("The other computer hung up.")
        })
        .await
        .map_err(|_| "No answer from that computer.")??;
        let _ = ws.close(None).await;
        let mut i = self.lock();
        i.me.key = Some(key);
        i.me.role = Role::Follow;
        i.me.address = Some(address);
        self.save_me(&i);
        self.tell();
        self.turn.send_modify(|n| *n += 1);
        Ok(())
    }

    /// Forgets the booth: its key, the plan and the names.
    pub fn leave(&self) -> Result<(), String> {
        let mut i = self.lock();
        if i.me.role == Role::Clock && i.booth.at.phase == Phase::Running {
            return no("The service is running. Finish it first.");
        }
        let device = i.me.device.clone();
        if i.me.churchsuite {
            self.cfg.vault.write(None)?;
        }
        i.me = Me { device, ..Default::default() };
        i.booth = Booth::default();
        i.phones.clear();
        i.source = Source::default();
        i.link = Link { since_ms: now_ms(), ..Default::default() };
        self.save_me(&i);
        self.save_booth(&i);
        self.tell();
        self.turn.send_modify(|n| *n += 1);
        Ok(())
    }

    pub fn set_me(&self, station: Option<Station>, person: &str) -> Result<(), String> {
        let mut i = self.lock();
        if station == Some(Station::Lead) && i.me.role != Role::Clock {
            return no("Tech Lead is on the computer that runs the clock.");
        }
        i.me.station = station;
        i.me.person = person.trim().chars().take(40).collect();
        self.save_me(&i);
        if i.me.role == Role::Clock {
            self.note_myself(&mut i);
            self.shared_change(&mut i);
        }
        self.tell();
        Ok(())
    }

    /// The computer that runs the clock is on the list like any other.
    fn note_myself(&self, i: &mut Inner) {
        let mine = Device {
            id: i.me.device.clone(),
            name: self.cfg.computer.clone(),
            station: i.me.station,
            person: i.me.person.clone(),
            phone: false,
            online: true,
            address: my_ip().map(|ip| ip.to_string()).unwrap_or_default(),
            port: self.cfg.port,
        };
        put_device(&mut i.booth, mine);
    }

    pub async fn act(&self, cmd: Command) -> Result<(), String> {
        let wait = {
            let mut i = self.lock();
            match i.me.role {
                Role::New => return no("This computer isn't part of a booth yet."),
                Role::Clock => {
                    let who = i.me.person.clone();
                    i.booth.apply(cmd, &who, true, now_ms())?;
                    self.shared_change(&mut i);
                    return Ok(());
                }
                Role::Follow => {
                    let (tx, rx) = oneshot::channel();
                    let sent = i.to_clock.as_ref().is_some_and(|c| c.send((cmd, tx)).is_ok());
                    if !sent {
                        return no("The Tech Lead's computer isn't answering.");
                    }
                    rx
                }
            }
        };
        match timeout(Duration::from_secs(3), wait).await {
            Ok(Ok(answer)) => answer,
            _ => no("The Tech Lead's computer didn't answer. That may not have gone through."),
        }
    }

    fn may_take_over(i: &Inner) -> Result<(), String> {
        if i.me.role != Role::Follow || i.me.station != Some(Station::Screen) {
            return no("Only the Screen computer can take over.");
        }
        if i.link.up {
            return no("The Tech Lead's computer is still answering.");
        }
        if i.booth.plan.is_none() {
            return no("This computer has no copy of the plan.");
        }
        Ok(())
    }

    /// A person presses this on the Screen computer. It never happens by
    /// itself, so two computers can't both have Go.
    pub fn take_over(&self) -> Result<(), String> {
        let mut i = self.lock();
        Self::may_take_over(&i)?;
        self.become_clock(&mut i);
        Ok(())
    }

    fn become_clock(&self, i: &mut Inner) {
        let now = now_ms();
        // The copy is in the old clock's time. Move it into ours.
        let shift = -i.offset_ms;
        let at = &mut i.booth.at;
        at.started_ms += shift;
        at.paused_at = at.paused_at.map(|p| p + shift);
        for d in &mut at.done {
            d.started_ms += shift;
            d.ended_ms += shift;
        }
        i.offset_ms = 0;
        i.booth.undo = None;
        i.booth.go_locked_until = 0;
        i.booth.term += 1;
        i.booth.devices.iter_mut().for_each(|d| d.online = false);
        i.me.role = Role::Clock;
        i.me.chosen_plan = i.booth.plan.as_ref().map(|p| p.id);
        if i.me.station.is_none() {
            i.me.station = Some(Station::Lead);
        }
        let words = format!("{} now runs the clock. Go is there.", self.cfg.computer);
        i.booth.say(None, "D1 Production", words, now);
        self.note_myself(i);
        self.save_me(i);
        self.shared_change(i);
        self.turn.send_modify(|n| *n += 1);
    }

    /// Gives the clock to another computer, such as back to the Tech Lead's.
    pub fn hand_over(&self, device: &str) -> Result<(), String> {
        let mut i = self.lock();
        if i.me.role != Role::Clock {
            return no("This computer doesn't run the clock.");
        }
        if !i.booth.devices.iter().any(|d| d.id == device && d.online && !d.phone && d.id != i.me.device) {
            return no("That computer isn't here.");
        }
        i.hand_to = Some(device.into());
        self.tell();
        Ok(())
    }

    /// Steps down the moment the other computer has been told, so there is
    /// never a time when both have Go.
    fn step_down_for(&self, device: &str) {
        let mut i = self.lock();
        i.hand_to = None;
        i.me.role = Role::Follow;
        i.me.address = i.booth.devices.iter().find(|d| d.id == device).map(|d| format!("{}:{}", d.address, d.port));
        if i.me.station == Some(Station::Lead) {
            i.me.station = None;
        }
        self.save_me(&i);
        self.tell();
        self.turn.send_modify(|n| *n += 1);
    }

    pub fn new_code(&self) -> Result<(), String> {
        let mut i = self.lock();
        if i.me.role != Role::Clock {
            return no("Setup codes come from the computer that runs the clock.");
        }
        let code = format!("{:06}", rand::rngs::OsRng.gen_range(0..1_000_000));
        i.code = Some(Code { code, until_ms: now_ms() + CODE_MS, wrong: 0 });
        self.tell();
        Ok(())
    }

    pub fn answer_phone(&self, number: &str, yes: bool) -> Result<(), String> {
        let mut i = self.lock();
        let at = i.waiting.iter().position(|w| w.number == number).ok_or("That phone has gone.")?;
        let w = i.waiting.remove(at);
        let _ = w.answer.send(yes);
        self.tell();
        Ok(())
    }

    pub fn remove_phone(&self, id: &str) -> Result<(), String> {
        let mut i = self.lock();
        i.phones.retain(|p| p.id != id);
        i.booth.devices.retain(|d| d.id != id);
        self.shared_change(&mut i);
        Ok(())
    }

    // ── ChurchSuite, on the clock only ──────────────────────────────────────

    /// Tries the keys before keeping them.
    pub async fn connect_churchsuite(&self, keys: Keys) -> Result<(), String> {
        if self.lock().me.role != Role::Clock {
            return no("ChurchSuite is connected on the computer that runs the clock.");
        }
        let keys = Keys { id: keys.id.trim().into(), secret: keys.secret.trim().into() };
        ChurchSuite::new(keys.clone())?.plans(now_ms()).await?;
        self.cfg.vault.write(Some(&keys))?;
        let mut i = self.lock();
        i.me.churchsuite = true;
        i.source.connected = true;
        self.save_me(&i);
        self.tell();
        self.refresh.notify_one();
        Ok(())
    }

    pub fn refresh_plan(&self) {
        self.refresh.notify_one();
    }

    pub fn choose_plan(&self, id: i64) -> Result<(), String> {
        let mut i = self.lock();
        if i.booth.at.phase == Phase::Running {
            return no("The plan is locked while the service is running.");
        }
        i.me.chosen_plan = Some(id);
        self.save_me(&i);
        self.refresh.notify_one();
        Ok(())
    }

    async fn keep_plan_fresh(self: Arc<Self>) {
        let mut tick = interval(PLAN_EVERY);
        tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
        loop {
            tokio::select! { _ = tick.tick() => {}, _ = self.refresh.notified() => {} }
            {
                let mut i = self.lock();
                if !i.me.churchsuite || i.booth.at.phase == Phase::Running {
                    continue;
                }
                i.source.reading = true;
            }
            self.tell();
            let got = self.read_plan().await;
            let mut i = self.lock();
            i.source.reading = false;
            i.source.problem = got.err();
            self.tell();
        }
    }

    async fn read_plan(&self) -> Result<(), String> {
        let keys = self.cfg.vault.read().ok_or("The ChurchSuite keys can't be read on this computer. Enter them again in Setup.")?;
        let cs = ChurchSuite::new(keys)?;
        let now = now_ms();
        let plans = cs.plans(now).await?;
        let wanted = {
            let mut i = self.lock();
            i.source.plans = plans.clone();
            // Stay on the plan that was chosen, or the one already open, for its whole day.
            let today = london_date(now);
            let open = i.booth.plan.as_ref().filter(|p| p.date == today).map(|p| p.id);
            let keep = i.me.chosen_plan.or(open);
            plans.iter().find(|p| Some(p.id) == keep).or_else(|| pick_plan(&plans, now)).cloned()
        };
        let Some(wanted) = wanted else {
            return no("There is no published plan in ChurchSuite for the next two weeks.");
        };
        let (plan, rota_problem) = cs.plan(&wanted, now).await?;
        if plan.items.is_empty() {
            return Err(format!("{} has no items in ChurchSuite yet.", wanted.name));
        }
        self.take_plan(plan)?;
        let mut i = self.lock();
        i.source.read_ms = Some(now);
        i.source.rota_problem = rota_problem;
        Ok(())
    }

    /// Takes what a plan page showed.
    pub fn take_linked_plan(&self, link: &PlanLink, page: &serde_json::Value) -> Result<(), String> {
        if self.lock().me.role != Role::Clock {
            return no("The plan is opened on the computer that runs the clock.");
        }
        self.take_plan(plan_link::read(link, page, now_ms())?)?;
        let mut i = self.lock();
        i.me.link = Some(link.url.clone());
        i.source.link = Some(link.url.clone());
        i.source.problem = None;
        self.save_me(&i);
        self.tell();
        Ok(())
    }

    pub fn take_plan(&self, plan: Plan) -> Result<(), String> {
        let mut i = self.lock();
        let other = i.booth.plan.as_ref().is_some_and(|p| p.id != plan.id);
        i.booth.take_plan(plan, now_ms())?;
        if other {
            // Phones are let in for one service at a time.
            i.phones.clear();
            i.booth.devices.retain(|d| !d.phone);
        }
        self.shared_change(&mut i);
        Ok(())
    }

    // ── Running the clock ───────────────────────────────────────────────────

    async fn run_clock(self: Arc<Self>) {
        {
            let mut i = self.lock();
            i.link = Link { up: true, since_ms: now_ms(), problem: None };
            i.offset_ms = 0;
            i.open.clear();
            self.note_myself(&mut i);
            self.shared_change(&mut i);
        }
        let app = Router::new().route("/", get(page)).route("/assets/{*path}", get(asset)).route("/ws", get(socket)).with_state(self.clone());
        let listener = loop {
            match listen(self.cfg.port) {
                Ok(l) => break l,
                Err(e) => {
                    self.lock().link.problem = Some(format!("Other computers can't reach this one: {e}"));
                    self.tell();
                    sleep(Duration::from_secs(2)).await;
                }
            }
        };
        self.lock().link.problem = None;
        self.tell();
        let plan = self.clone().keep_plan_fresh();
        let serve = async { axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>()).await };
        // Ending this future (a change of turn) closes the lot.
        tokio::select! { _ = serve => {}, _ = plan => {}, _ = self.call_out() => {} }
    }

    async fn call_out(&self) {
        let Some(port) = self.cfg.beacon_port else { return std::future::pending().await };
        let Ok(socket) = tokio::net::UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).await else { return std::future::pending().await };
        let _ = socket.set_broadcast(true);
        let mut tick = interval(Duration::from_secs(1));
        loop {
            tick.tick().await;
            let Some(bytes) = self.beacon() else { continue };
            let mut to = vec![Ipv4Addr::LOCALHOST];
            to.extend(if_addrs::get_if_addrs().into_iter().flatten().filter_map(|i| match i.addr {
                if_addrs::IfAddr::V4(a) if !a.ip.is_loopback() => a.broadcast,
                _ => None,
            }));
            for ip in to {
                let _ = socket.send_to(&bytes, (ip, port)).await;
            }
        }
    }

    fn beacon(&self) -> Option<Vec<u8>> {
        let i = self.lock();
        let key = i.me.key.as_ref()?;
        let mut b = Beacon { d1p: 1, booth: booth_id(key), device: i.me.device.clone(), name: self.cfg.computer.clone(), term: i.booth.term, port: self.cfg.port, sign: String::new() };
        b.sign = sign(key, &b.words());
        serde_json::to_vec(&b).ok()
    }

    async fn listen_for_clocks(self: Arc<Self>, port: u16) {
        let socket = loop {
            match listen_udp(port) {
                Ok(s) => break s,
                Err(_) => sleep(Duration::from_secs(5)).await,
            }
        };
        let mut buf = [0u8; 1024];
        loop {
            let Ok((n, from)) = socket.recv_from(&mut buf).await else {
                sleep(Duration::from_secs(1)).await;
                continue;
            };
            if let Ok(b) = serde_json::from_slice::<Beacon>(&buf[..n]) {
                self.heard_clock(b, from.ip());
            }
        }
    }

    pub fn heard_clock(&self, b: Beacon, from: IpAddr) {
        let mut i = self.lock();
        if b.device == i.me.device || b.d1p != 1 {
            return;
        }
        if let Some(key) = &i.me.key {
            // Once in a booth, only that booth's own clock counts.
            if !signed(key, &b.words(), &b.sign) {
                return;
            }
            // Another computer took over while this one was away. It keeps Go.
            if i.me.role == Role::Clock && b.term > i.booth.term {
                i.me.role = Role::Follow;
                i.me.address = Some(format!("{from}:{}", b.port));
                if i.me.station == Some(Station::Lead) {
                    i.me.station = None;
                }
                i.link = Link { since_ms: now_ms(), ..Default::default() };
                self.save_me(&i);
                self.turn.send_modify(|n| *n += 1);
            }
        }
        if i.heard.len() > 32 {
            i.heard.clear();
        }
        let address = format!("{from}:{}", b.port);
        let fresh = i.heard.insert(b.device.clone(), (b, address, now_ms())).is_none();
        if fresh {
            self.tell();
        }
    }

    // ── Following ───────────────────────────────────────────────────────────

    /// The newest clock heard lately, or the last one that worked.
    fn clock_address(&self) -> Option<String> {
        let i = self.lock();
        let now = now_ms();
        let booth = i.me.key.as_ref().map(|k| booth_id(k))?;
        i.heard
            .values()
            .filter(|(b, _, at)| b.booth == booth && now - at < 5_000)
            .max_by_key(|(b, _, _)| b.term)
            .map(|(_, a, _)| a.clone())
            .or_else(|| i.me.address.clone())
    }

    async fn run_follow(self: Arc<Self>) {
        {
            let mut i = self.lock();
            i.link = Link { since_ms: now_ms(), ..Default::default() };
        }
        loop {
            if let Some(address) = self.clock_address() {
                let why = self.follow(&address).await;
                let mut i = self.lock();
                i.to_clock = None;
                if i.link.up {
                    i.link = Link { up: false, since_ms: now_ms(), problem: None };
                }
                i.link.problem = why.err();
                drop(i);
                self.tell();
            }
            sleep(Duration::from_secs(1)).await;
        }
    }

    async fn follow(&self, address: &str) -> Result<(), String> {
        let quiet = || "The Tech Lead's computer isn't answering.".to_string();
        let (ws, _) = timeout(QUIET, tokio_tungstenite::connect_async(format!("ws://{address}/ws"))).await.map_err(|_| quiet())?.map_err(|_| quiet())?;
        let (mut out, mut inn) = ws.split();
        let say = |m: &ToClock| Out::text(serde_json::to_string(m).unwrap_or_default());
        let mine = random_hex(16);
        let (tx, mut rx) = mpsc::unbounded_channel::<(Command, Reply)>();
        let mut asked: HashMap<u64, Reply> = HashMap::new();
        let mut next = 0u64;
        let mut trusted = false;
        let mut told = None;
        let mut changed = self.changed.subscribe();
        loop {
            tokio::select! {
                m = timeout(QUIET, inn.next()) => {
                    let m = m.map_err(|_| quiet())?.ok_or_else(quiet)?.map_err(|_| quiet())?;
                    let Ok(t) = m.to_text() else { continue };
                    if t.is_empty() {
                        continue;
                    }
                    // Never carry on quietly with old information.
                    let m = serde_json::from_str::<FromClock>(t).map_err(|e| {
                        eprintln!("⚠️ unreadable update: {e}");
                        "This computer can't read the Tech Lead's updates. Put the same version of D1 Production on both.".to_string()
                    })?;
                    match m {
                        FromClock::Hello { nonce } => {
                            let enter = {
                                let i = self.lock();
                                let key = i.me.key.as_ref().ok_or("No booth key.")?;
                                told = Some((i.me.station, i.me.person.clone()));
                                ToClock::Enter { device: i.me.device.clone(), name: self.cfg.computer.clone(), station: i.me.station, person: i.me.person.clone(), port: self.cfg.port, nonce: mine.clone(), proof: sign(key, &format!("enter|{nonce}|{}", i.me.device)) }
                            };
                            out.send(say(&enter)).await.map_err(|_| quiet())?;
                        }
                        FromClock::Welcome { proof } => {
                            let mut i = self.lock();
                            let key = i.me.key.clone().ok_or("No booth key.")?;
                            if !signed(&key, &format!("welcome|{mine}"), &proof) {
                                return no("That computer isn't part of this booth.");
                            }
                            trusted = true;
                            i.to_clock = Some(tx.clone());
                            if i.me.address.as_deref() != Some(address) {
                                i.me.address = Some(address.to_string());
                                self.save_me(&i);
                            }
                            i.link = Link { up: true, since_ms: now_ms(), problem: None };
                            drop(i);
                            self.tell();
                        }
                        FromClock::State { booth, phones, now } if trusted => {
                            let mut i = self.lock();
                            i.offset_ms = now - now_ms();
                            i.booth = *booth;
                            i.phones = phones;
                            self.save_booth(&i);
                            drop(i);
                            self.tell();
                        }
                        FromClock::Beat { now } if trusted => self.lock().offset_ms = now - now_ms(),
                        FromClock::YouRunIt if trusted => {
                            let mut i = self.lock();
                            i.to_clock = None;
                            // The station it has is somebody else's job now.
                            i.me.station = i.me.station.filter(|s| *s == Station::Screen);
                            self.become_clock(&mut i);
                            return Ok(());
                        }
                        FromClock::Done { id, error } => {
                            if let Some(r) = asked.remove(&id) {
                                let _ = r.send(error.map_or(Ok(()), Err));
                            }
                        }
                        FromClock::No { why } => return Err(why),
                        _ => {}
                    }
                }
                Some((cmd, reply)) = rx.recv() => {
                    next += 1;
                    asked.insert(next, reply);
                    out.send(say(&ToClock::Do { id: next, cmd })).await.map_err(|_| quiet())?;
                }
                _ = changed.changed(), if trusted => {
                    // This computer moved to another station, or someone else sat down.
                    let me = { let i = self.lock(); (i.me.station, i.me.person.clone()) };
                    if told.as_ref() != Some(&me) {
                        told = Some(me.clone());
                        out.send(say(&ToClock::Me { station: me.0, person: me.1 })).await.map_err(|_| quiet())?;
                    }
                }
            }
        }
    }

    // ── Serving computers and phones ────────────────────────────────────────

    fn is_clock(&self) -> bool {
        self.lock().me.role == Role::Clock
    }

    fn try_code(&self, code: &str) -> Result<String, String> {
        let mut i = self.lock();
        let now = now_ms();
        let key = i.me.key.clone().ok_or("This computer has no booth.")?;
        let Some(c) = i.code.as_mut().filter(|c| c.until_ms > now) else {
            return no("That code isn't in use. Ask the Tech Lead for a new one.");
        };
        if c.code != code {
            c.wrong += 1;
            if c.wrong >= CODE_TRIES {
                i.code = None;
                self.tell();
            }
            return no("That isn't the code.");
        }
        i.code = None; // One computer, one code.
        self.tell();
        Ok(key)
    }

    fn came_online(&self, d: Device) {
        let mut i = self.lock();
        *i.open.entry(d.id.clone()).or_default() += 1;
        put_device(&mut i.booth, d);
        self.shared_change(&mut i);
    }

    fn went_away(&self, id: &str) {
        let mut i = self.lock();
        let left = i.open.get_mut(id).map(|n| {
            *n = n.saturating_sub(1);
            *n
        });
        if left.unwrap_or(0) == 0 {
            i.open.remove(id);
            if let Some(d) = i.booth.devices.iter_mut().find(|d| d.id == id) {
                d.online = false;
            }
            if i.me.role == Role::Clock {
                self.shared_change(&mut i);
            }
        }
    }

    /// A command from another computer or a phone: only for its own station.
    fn from_afar(&self, id: &str, cmd: Command) -> Result<(), String> {
        let mut i = self.lock();
        let d = i.booth.devices.iter().find(|d| d.id == id).cloned().ok_or("This device was taken off the booth.")?;
        if cmd.station().is_none() || cmd.station() != d.station {
            return no("Only the Tech Lead can do that.");
        }
        if d.phone && matches!(cmd, Command::SetCue { .. }) {
            return no("Cues are changed on a booth computer.");
        }
        i.booth.apply(cmd, &d.person, false, now_ms())?;
        self.shared_change(&mut i);
        Ok(())
    }

    async fn computer(&self, ws: &mut WebSocket, device: String) {
        let mut changed = self.changed.subscribe();
        let mut beat = interval(Duration::from_secs(1));
        let mut sent = None;
        loop {
            let state = {
                let i = self.lock();
                (sent != Some(i.booth.rev)).then(|| {
                    sent = Some(i.booth.rev);
                    FromClock::State { booth: Box::new(i.booth.clone()), phones: i.phones.clone(), now: now_ms() }
                })
            };
            if let Some(s) = state {
                if send(ws, &s).await.is_err() {
                    return;
                }
            }
            if self.lock().hand_to.as_deref() == Some(&device) {
                if send(ws, &FromClock::YouRunIt).await.is_ok() {
                    self.step_down_for(&device);
                }
                return;
            }
            tokio::select! {
                _ = changed.changed() => {}
                _ = beat.tick() => if send(ws, &FromClock::Beat { now: now_ms() }).await.is_err() { return },
                m = receive(ws) => match m {
                    Some(ToClock::Do { id, cmd }) => {
                        let error = self.from_afar(&device, cmd).err();
                        if send(ws, &FromClock::Done { id, error }).await.is_err() { return }
                    }
                    Some(ToClock::Me { station, person }) => {
                        let mut i = self.lock();
                        if let Some(d) = i.booth.devices.iter_mut().find(|d| d.id == device) {
                            d.station = station.filter(|s| *s != Station::Lead);
                            d.person = person.chars().take(40).collect();
                            self.shared_change(&mut i);
                        }
                    }
                    Some(_) => {}
                    None => return,
                },
            }
        }
    }

    fn stand_in(i: &Inner) -> Option<String> {
        let d = i.booth.devices.iter().find(|d| d.station == Some(Station::Screen) && !d.phone && !d.address.is_empty())?;
        Some(format!("{}:{}", d.address, d.port))
    }

    async fn phone(&self, ws: &mut WebSocket, id: String) {
        let mut changed = self.changed.subscribe();
        let mut beat = interval(Duration::from_secs(1));
        let mut sent = None;
        loop {
            if !self.lock().phones.iter().any(|p| p.id == id) {
                let _ = send(ws, &FromClock::No { why: "This phone is signed out.".into() }).await;
                return;
            }
            let view = {
                let i = self.lock();
                let now = now_ms();
                (sent != Some(i.booth.rev)).then(|| {
                    sent = Some(i.booth.rev);
                    FromClock::PhoneState { view: Box::new(phone_view(&i.booth, now, Self::stand_in(&i))), now }
                })
            };
            if let Some(v) = view {
                if send(ws, &v).await.is_err() {
                    return;
                }
            }
            tokio::select! {
                _ = changed.changed() => {}
                _ = beat.tick() => if send(ws, &FromClock::Beat { now: now_ms() }).await.is_err() { return },
                m = receive(ws) => match m {
                    Some(ToClock::Do { id: n, cmd }) => {
                        let error = self.from_afar(&id, cmd).err();
                        if send(ws, &FromClock::Done { id: n, error }).await.is_err() { return }
                    }
                    Some(_) => {}
                    None => return,
                },
            }
        }
    }

    /// Shows a number on the phone and waits for the Tech Lead's yes.
    async fn let_phone_in(&self, ws: &mut WebSocket, name: &str) -> Option<PhonePass> {
        let (tx, mut answer) = oneshot::channel();
        let number = {
            let mut i = self.lock();
            (i.waiting.len() < MAX_WAITING).then(|| {
                let number = loop {
                    let n = format!("{:04}", rand::rngs::OsRng.gen_range(0..10_000));
                    if !i.waiting.iter().any(|w| w.number == n) {
                        break n;
                    }
                };
                i.waiting.push(WaitingPhone { number: number.clone(), name: name.into(), answer: tx });
                number
            })
        };
        let Some(number) = number else {
            let _ = send(ws, &FromClock::No { why: "Too many phones are waiting. Try again in a minute.".into() }).await;
            return None;
        };
        self.tell();
        let mut beat = interval(Duration::from_secs(1));
        let mut ok = send(ws, &FromClock::Wait { number: number.clone() }).await.is_ok();
        let mut yes = false;
        while ok {
            tokio::select! {
                a = &mut answer => { yes = a.unwrap_or(false); break }
                _ = beat.tick() => ok = send(ws, &FromClock::Beat { now: now_ms() }).await.is_ok(),
                m = receive(ws) => ok = m.is_some(),
            }
        }
        self.lock().waiting.retain(|w| w.number != number);
        self.tell();
        if !yes {
            let _ = send(ws, &FromClock::No { why: "The Tech Lead said no.".into() }).await;
            return None;
        }
        let pass = random_hex(24);
        let p = PhonePass { id: random_hex(8), name: name.into(), digest: digest(&pass) };
        self.lock().phones.push(p.clone());
        send(ws, &FromClock::PhoneIn { pass }).await.ok()?;
        Some(p)
    }

    async fn serve_socket(self: Arc<Self>, mut ws: WebSocket, from: SocketAddr, same_site: bool, browser: bool) {
        let nonce = random_hex(16);
        if send(&mut ws, &FromClock::Hello { nonce: nonce.clone() }).await.is_err() {
            return;
        }
        let Ok(Some(first)) = timeout(Duration::from_secs(10), receive(&mut ws)).await else { return };
        let refuse = |why: String| FromClock::No { why };
        match first {
            // A web page has no business pairing or posing as a computer.
            ToClock::Join { .. } | ToClock::Enter { .. } if browser => {}
            ToClock::Join { code } => {
                let answer = match self.try_code(&code) {
                    Ok(key) => FromClock::Key { key },
                    Err(why) => refuse(why),
                };
                let _ = send(&mut ws, &answer).await;
            }
            ToClock::Enter { device, name, station, person, port, nonce: theirs, proof } => {
                let key = self.lock().me.key.clone().unwrap_or_default();
                if key.is_empty() || device.len() > 64 || !signed(&key, &format!("enter|{nonce}|{device}"), &proof) {
                    let _ = send(&mut ws, &refuse("This computer isn't part of the booth. Set it up again.".into())).await;
                    return;
                }
                if send(&mut ws, &FromClock::Welcome { proof: sign(&key, &format!("welcome|{theirs}")) }).await.is_err() {
                    return;
                }
                let station = station.filter(|s| *s != Station::Lead);
                self.came_online(Device { id: device.clone(), name: name.chars().take(60).collect(), station, person: person.chars().take(40).collect(), phone: false, online: true, address: from.ip().to_string(), port });
                self.computer(&mut ws, device.clone()).await;
                self.went_away(&device);
            }
            ToClock::Phone { name, pass } => {
                let name: String = name.trim().chars().take(30).collect();
                let known = pass.and_then(|p| {
                    let d = digest(&p);
                    self.lock().phones.iter().find(|x| x.digest == d).cloned()
                });
                let p = match known {
                    Some(p) => p,
                    // A new phone has to have come through our own page.
                    None if !same_site || name.is_empty() => return,
                    None => match self.let_phone_in(&mut ws, &name).await {
                        Some(p) => p,
                        None => return,
                    },
                };
                self.came_online(Device { id: p.id.clone(), name: "Phone".into(), station: Some(Station::Photography), person: p.name.clone(), phone: true, online: true, address: from.ip().to_string(), port: 0 });
                self.phone(&mut ws, p.id.clone()).await;
                self.went_away(&p.id);
            }
            _ => {}
        }
    }
}

fn put_device(b: &mut Booth, d: Device) {
    match b.devices.iter_mut().find(|x| x.id == d.id) {
        Some(x) => *x = d,
        None => b.devices.push(d),
    }
}

fn with_port(address: &str) -> Result<String, String> {
    let a = address.trim();
    if a.is_empty() || a.contains(['/', ' ', '?', '#', '@']) {
        return no("Type the address shown on the Tech Lead's computer.");
    }
    Ok(if a.contains(':') { a.to_string() } else { format!("{a}:{PORT}") })
}

fn listen(port: u16) -> std::io::Result<tokio::net::TcpListener> {
    let s = tokio::net::TcpSocket::new_v4()?;
    // So the clock can come straight back after a restart. Not on Windows,
    // where the same setting would let two programs share the port.
    #[cfg(not(windows))]
    s.set_reuseaddr(true)?;
    s.bind((Ipv4Addr::UNSPECIFIED, port).into())?;
    s.listen(64)
}

fn listen_udp(port: u16) -> std::io::Result<tokio::net::UdpSocket> {
    use socket2::{Domain, Protocol, Socket, Type};
    let s = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
    s.set_reuse_address(true)?;
    #[cfg(unix)]
    s.set_reuse_port(true)?;
    s.set_nonblocking(true)?;
    s.bind(&SocketAddr::from((Ipv4Addr::UNSPECIFIED, port)).into())?;
    tokio::net::UdpSocket::from_std(s.into())
}

async fn send(ws: &mut WebSocket, m: &FromClock) -> Result<(), ()> {
    let text = serde_json::to_string(m).map_err(|_| ())?;
    timeout(QUIET, ws.send(Ws::Text(text.into()))).await.map_err(|_| ())?.map_err(|_| ())
}

/// The next message that makes sense, or None when the other side has gone.
async fn receive(ws: &mut WebSocket) -> Option<ToClock> {
    loop {
        match ws.recv().await?.ok()? {
            Ws::Text(t) => {
                if let Ok(m) = serde_json::from_str(&t) {
                    return Some(m);
                }
            }
            Ws::Close(_) => return None,
            _ => {}
        }
    }
}

// ── Web: the phone page and the socket ──────────────────────────────────────

fn file(node: &Node, path: &str) -> Response {
    match (node.cfg.assets)(path) {
        Some((kind, bytes)) => (
            [
                (header::CONTENT_TYPE, kind),
                (header::CACHE_CONTROL, "no-cache".into()),
                (header::X_CONTENT_TYPE_OPTIONS, "nosniff".into()),
                (header::X_FRAME_OPTIONS, "DENY".into()),
                (header::REFERRER_POLICY, "no-referrer".into()),
            ],
            bytes,
        )
            .into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}
async fn page(Shared(n): Shared<Arc<Node>>) -> Response {
    file(&n, "phone.html")
}
async fn asset(Shared(n): Shared<Arc<Node>>, UrlPath(path): UrlPath<String>) -> Response {
    if path.contains("..") {
        return StatusCode::NOT_FOUND.into_response();
    }
    file(&n, &format!("assets/{path}"))
}
async fn socket(Shared(n): Shared<Arc<Node>>, ConnectInfo(from): ConnectInfo<SocketAddr>, headers: HeaderMap, up: WebSocketUpgrade) -> Response {
    if !n.is_clock() {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    }
    let of = |h: header::HeaderName| headers.get(h).and_then(|v| v.to_str().ok()).unwrap_or_default().to_string();
    let origin = of(header::ORIGIN);
    let same_site = origin.strip_prefix("http://").is_some_and(|o| o == of(header::HOST));
    up.max_message_size(64 * 1024).on_upgrade(move |ws| {
        let gone = n.turn.subscribe();
        async move {
            let mut gone = gone;
            // Losing the clock hangs up on everyone, so they look for the new one.
            tokio::select! { _ = gone.changed() => {}, _ = n.clone().serve_socket(ws, from, same_site, !origin.is_empty()) => {} }
        }
    })
}

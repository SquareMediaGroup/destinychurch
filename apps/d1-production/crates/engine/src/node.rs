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
use crate::gear::{self, ByDevice, GearAct, GearSetup, GearState, Gearbox};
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
/// A phone in a pocket sleeps; it comes straight back when it wakes.
const PHONE_QUIET: Duration = Duration::from_secs(15);
const PLAN_EVERY: Duration = Duration::from_secs(5 * 60);

/// Files the phone page is made of: path in, (type, bytes) out.
pub type Assets = Arc<dyn Fn(&str) -> Option<(String, Vec<u8>)> + Send + Sync>;

/// Where the ChurchSuite keys live: the Mac's keychain or Windows' credentials.
pub trait Vault: Send + Sync {
    fn read(&self) -> Option<Keys>;
    fn write(&self, keys: Option<&Keys>) -> Result<(), String>;
    /// OBS's password.
    fn read_stream(&self) -> Option<String> {
        None
    }
    fn write_stream(&self, _password: &str) -> Result<(), String> {
        Ok(())
    }
}

type Answer = std::pin::Pin<Box<dyn std::future::Future<Output = Result<(), String>> + Send>>;
/// Gear requests older than this are dropped: a computer that was asleep must
/// not wake up and carry out the last item's.
const STALE_MS: i64 = 2500;
fn stale(now: i64, at: i64) -> bool {
    at != 0 && now - at > STALE_MS
}

enum Errand {
    Do(Command),
    Work(GearAct),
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
#[serde(default)]
struct Me {
    device: String,
    role: Role,
    key: Option<String>,
    station: Option<Station>,
    person: String,
    address: Option<String>,
    chosen_plan: Option<i64>,
    link: Option<String>,
    churchsuite: bool,
    /// Where the other computers were. Kept apart from the service, so a
    /// damaged copy of that doesn't leave this one lost.
    known: Vec<String>,
    /// The gear set up on this computer.
    gear: GearSetup,
    /// It ran the clock last, so a person may have it run again.
    was_clock: bool,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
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
    pub host: bool,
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
    /// This computer can't write to its disk.
    pub not_saving: bool,
    /// Whether the Screen computer could be reached if it had to take over.
    /// None when there isn't one, or it hasn't been tried yet.
    pub stand_in_ready: Option<bool>,
    /// All the booth's gear, and what is set up on this computer.
    pub gear: GearState,
    pub gear_setup: GearSetup,
    /// What the next Go will send, in words.
    pub go_will: Vec<(gear::System, String)>,
    /// What somebody would expect it to send, and it won't: (system, the cue).
    pub by_hand: Vec<(gear::System, String)>,
    /// Sound inputs here, once asked for.
    pub inputs: Vec<String>,
    /// MIDI inputs here, found at the same time.
    pub midi: Vec<String>,
    /// NDI sources, once asked for, and why there are none.
    pub pictures: Vec<String>,
    pub pictures_problem: Option<String>,
    pub model: Model,
}

/// The speech model on this computer.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Model {
    /// This build can't listen.
    #[default]
    Never,
    Missing,
    /// So many per cent of the way.
    Coming(u8),
    Ready,
}

struct WaitingPhone {
    number: String,
    name: String,
    host: bool,
    answer: oneshot::Sender<bool>,
}

type Reply = oneshot::Sender<Result<(), String>>;
type GearLine = mpsc::UnboundedSender<(GearAct, Reply)>;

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
    to_clock: Option<mpsc::UnboundedSender<(Errand, Reply)>>,
    /// The computer about to be given the clock.
    hand_to: Option<(String, std::time::Instant)>,
    stand_in_ready: Option<bool>,
    /// Every computer's gear, on the clock. On the others, one entry: the lot.
    gear: ByDevice,
    gear_rev: u64,
    /// Looks just asked for or let go: (on, when).
    looks_sent: HashMap<i64, (bool, i64)>,
    /// What was live when Go last cut, for Undo.
    live_before: Option<u16>,
    inputs: Vec<String>,
    midi: Vec<String>,
    tracks: Option<d1p_gear::Reading<gear::Tracks>>,
    pictures: Vec<String>,
    pictures_problem: Option<String>,
    model: Model,
    following: Option<d1p_gear::Reading<gear::Following>>,
    /// To ask another computer to work its gear.
    gear_lines: HashMap<String, GearLine>,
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
    saver: store::Saver,
    gearbox: Mutex<Gearbox>,
    closing: std::sync::atomic::AtomicBool,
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
        let mut lost = false;
        let mut me: Me = match store::load(&cfg.dir.join("computer.json")) {
            store::Loaded::Good(me) => me,
            store::Loaded::Nothing => Me::default(),
            store::Loaded::Damaged(older) => {
                lost = true;
                older.unwrap_or_default()
            }
        };
        if me.device.is_empty() {
            me.device = random_hex(8);
        }
        let saved: Saved = match store::load(&cfg.dir.join("booth.json")) {
            store::Loaded::Good(s) => s,
            store::Loaded::Nothing => Saved::default(),
            store::Loaded::Damaged(older) => {
                lost = true;
                older.unwrap_or_default()
            }
        };
        // An old or empty copy must never be handed out as the truth. Step
        // back and follow; a person can have this computer run again.
        let mut problem = None;
        if lost && me.role == Role::Clock {
            me.role = Role::Follow;
            me.was_clock = true;
            problem = Some("This computer's saved copy was damaged, so it has stepped back.".to_string());
        }
        let mut booth = saved.booth;
        if booth.checklists.is_empty() {
            booth.checklists = crate::cues::usual_checklists();
        }
        booth.devices.iter_mut().for_each(|d| d.online = false);
        // Plans saved before 0.4 don't say which usual cues an item takes.
        for item in booth.plan.iter_mut().flat_map(|p| &mut p.items).filter(|i| i.cue_kind.is_empty()) {
            item.cue_kind = crate::cues::cue_kind(&item.kind, &item.name, item.talk);
            booth.cues.standard.entry(item.cue_kind.to_lowercase()).or_insert_with(|| crate::cues::standard_for(&item.cue_kind));
        }
        if !me.gear.stream.is_empty() {
            me.gear.stream_password = cfg.vault.read_stream().unwrap_or_default();
        }
        let source = Source { connected: me.churchsuite, link: me.link.clone(), read_ms: booth.plan.as_ref().map(|p| p.read_ms), ..Default::default() };
        let node = Node {
            inner: Mutex::new(Inner {
                booth,
                phones: saved.phones,
                code: None,
                waiting: vec![],
                link: Link { since_ms: now_ms(), problem, ..Default::default() },
                offset_ms: 0,
                source,
                heard: HashMap::new(),
                to_clock: None,
                hand_to: None,
                stand_in_ready: None,
                gear: ByDevice::new(),
                gear_rev: 0,
                inputs: vec![],
                midi: vec![],
                tracks: None,
                pictures: vec![],
                pictures_problem: None,
                model: Model::default(),
                following: None,
                looks_sent: HashMap::new(),
                live_before: None,
                gear_lines: HashMap::new(),
                open: HashMap::new(),
                me,
            }),
            cfg,
            changed: watch::channel(0).0,
            turn: watch::channel(0).0,
            refresh: tokio::sync::Notify::new(),
            saver: store::Saver::default(),
            gearbox: Mutex::default(),
            closing: Default::default(),
        };
        node.save_me(&node.lock());
        Arc::new(node)
    }

    /// Runs until the app closes.
    pub async fn run(self: Arc<Self>) {
        if let Some(port) = self.cfg.beacon_port {
            tokio::spawn(self.clone().listen_for_clocks(port));
        }
        tokio::spawn(self.clone().serve());
        tokio::spawn(self.clone().mind_gear());
        #[cfg(feature = "hear")]
        tokio::spawn(self.clone().mind_singing());
        #[cfg(any(target_os = "macos", windows))]
        tokio::spawn(self.clone().mind_tracks());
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
        self.saver.save(self.cfg.dir.join("computer.json"), &i.me);
    }

    fn save_booth(&self, i: &mut Inner) {
        let known: Vec<String> = i.booth.devices.iter().filter(|d| !d.phone && d.port > 0 && !d.address.is_empty() && d.id != i.me.device).map(|d| format!("{}:{}", d.address, d.port)).collect();
        if !known.is_empty() && known != i.me.known {
            i.me.known = known;
            self.save_me(i);
        }
        #[derive(Serialize)]
        struct Ref<'a> {
            booth: &'a Booth,
            phones: &'a [PhonePass],
        }
        self.saver.save(self.cfg.dir.join("booth.json"), &Ref { booth: &i.booth, phones: &i.phones });
    }

    /// Before the app closes: waits for the last copy to reach the disk.
    pub fn flush(&self) {
        self.saver.flush();
    }

    /// Just before the app closes: saves, and hangs up on the gear. A camera
    /// that is moving is told to stop on the way out.
    pub fn close(&self) {
        self.flush();
        // Without touching what is set up, which must be there next time.
        self.closing.store(true, std::sync::atomic::Ordering::Relaxed);
        let had = {
            let mut g = self.gearbox.lock().unwrap_or_else(|e| e.into_inner());
            let had = !g.setup.cameras.is_empty();
            g.set(GearSetup::default());
            had
        };
        if had {
            std::thread::sleep(Duration::from_millis(150));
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
        let (go_will, by_hand) = Self::go_will(&i, now);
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
            waiting: i.waiting.iter().map(|w| Waiting { number: w.number.clone(), name: w.name.clone(), host: w.host }).collect(),
            phones: if clock { i.phones.iter().map(|p| (p.id.clone(), p.name.clone())).collect() } else { vec![] },
            address: if clock { my_ip().map(|ip| format!("{ip}:{}", self.cfg.port)) } else { None },
            source: i.source.clone(),
            found: i.heard.values().filter(|(_, _, at)| now - at < 10_000).map(|(b, a, _)| Found { name: b.name.clone(), address: a.clone() }).collect(),
            can_take_over: Self::may_take_over(&i).is_ok(),
            not_saving: self.saver.failing(),
            stand_in_ready: if clock { i.stand_in_ready } else { None },
            gear: Self::all_gear(&i),
            gear_setup: i.me.gear.clone(),
            inputs: i.inputs.clone(),
            midi: i.midi.clone(),
            pictures: i.pictures.clone(),
            pictures_problem: i.pictures_problem.clone(),
            model: i.model,
            go_will,
            by_hand,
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
        let i = self.lock();
        if i.me.role == Role::Clock && i.booth.at.phase == Phase::Running {
            return no("The service is running. Finish it first.");
        }
        let device = i.me.device.clone();
        let (keys, password) = (i.me.churchsuite, !i.me.gear.stream_password.is_empty());
        drop(i);
        if keys {
            self.cfg.vault.write(None)?;
        }
        if password {
            self.cfg.vault.write_stream("")?;
        }
        let mut i = self.lock();
        i.me = Me { device, ..Default::default() };
        i.booth = Booth { checklists: crate::cues::usual_checklists(), ..Default::default() };
        i.phones.clear();
        i.source = Source::default();
        i.link = Link { since_ms: now_ms(), ..Default::default() };
        self.save_me(&i);
        self.save_booth(&mut i);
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

    pub async fn act(self: &Arc<Self>, cmd: Command) -> Result<(), String> {
        let moves = matches!(cmd, Command::Go { .. } | Command::Jump { .. } | Command::UndoGo);
        let onward = !matches!(cmd, Command::UndoGo);
        let longer = if let Command::SetLength { item_id, seconds } = cmd { Some((item_id, seconds)) } else { None };
        let wait = {
            let mut i = self.lock();
            match i.me.role {
                Role::New => return no("This computer isn't part of a booth yet."),
                Role::Clock => {
                    let who = i.me.person.clone();
                    let was = longer.and_then(|(id, _)| i.booth.lengths.get(&id).copied().or_else(|| i.booth.plan.as_ref()?.item(id)?.seconds));
                    i.booth.apply(cmd, &who, true, now_ms())?;
                    self.shared_change(&mut i);
                    let on_now = longer.is_some_and(|(id, _)| i.booth.at.item_id == Some(id) && i.booth.plan.as_ref().and_then(|p| p.item(id)).is_some_and(|i| i.talk));
                    let timer = i.booth.talk_timer.clone().filter(|_| on_now && i.booth.on_go.contains(&gear::System::Slides));
                    let timer = timer.and_then(|name| Self::all_gear(&i).slides?.data.timers.iter().find(|t| t.name == name).map(|t| t.id.clone()));
                    drop(i);
                    if moves {
                        self.fire(onward);
                    }
                    match (timer, was, longer) {
                        (Some(id), Some(was), Some((_, to))) => Err(GearAct::Slides(d1p_gear::slides::Act::AddTime { id, seconds: to - was })),
                        _ => return Ok(()),
                    }
                }
                Role::Follow => {
                    let (tx, rx) = oneshot::channel();
                    let sent = i.to_clock.as_ref().is_some_and(|c| c.send((Errand::Do(cmd), tx)).is_ok());
                    if !sent {
                        return no("The Tech Lead's computer isn't answering.");
                    }
                    Ok(rx)
                }
            }
        };
        let wait = match wait {
            Ok(rx) => rx,
            // The preacher's own timer gets the extra minutes too.
            Err(timer) => return self.work_gear(timer).await.map_err(|e| format!("The time is changed here, but not on the stage screen. {e}")),
        };
        match timeout(Duration::from_secs(3), wait).await {
            Ok(Ok(answer)) => answer,
            _ => no("The Tech Lead's computer didn't answer. That may not have gone through."),
        }
    }

    fn may_take_over(i: &Inner) -> Result<(), String> {
        if i.me.role != Role::Follow || !(i.me.station == Some(Station::Screen) || i.me.was_clock) {
            return no("Only the Screen computer can take over.");
        }
        if i.link.up {
            return no("The Tech Lead's computer is still answering.");
        }
        if i.booth.plan.is_none() && !i.me.was_clock {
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
        i.me.was_clock = false;
        i.me.chosen_plan = i.booth.plan.as_ref().map(|p| p.id);
        if i.me.station.is_none() {
            i.me.station = Some(Station::Lead);
        }
        // By station, as phones see this too and computers are often named after people.
        let words = format!("The {} computer now runs the clock. Go is there.", i.me.station.unwrap_or(Station::Lead).label());
        i.booth.say(None, "D1 Production", words, now);
        self.note_myself(i);
        self.save_me(i);
        self.shared_change(i);
        self.turn.send_modify(|n| *n += 1);
    }

    /// Gives the clock to another computer, such as back to the Tech Lead's.
    pub async fn hand_over(&self, device: &str) -> Result<(), String> {
        {
            let mut i = self.lock();
            if i.me.role != Role::Clock {
                return no("This computer doesn't run the clock.");
            }
            if !i.booth.devices.iter().any(|d| d.id == device && d.online && !d.phone && d.id != i.me.device) {
                return no("That computer isn't here.");
            }
            i.hand_to = Some((device.into(), std::time::Instant::now()));
        }
        self.tell();
        // The other computer has to answer first. Until it does, Go stays here.
        for _ in 0..40 {
            sleep(Duration::from_millis(100)).await;
            if !self.is_clock() {
                return Ok(());
            }
        }
        self.lock().hand_to = None;
        no("That computer didn't answer, so Go is still here.")
    }

    /// Steps down the moment the other computer has been told, so there is
    /// never a time when both have Go.
    fn step_down_for(&self, device: &str) {
        let mut i = self.lock();
        i.hand_to = None;
        i.me.role = Role::Follow;
        i.me.was_clock = true;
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

    // ── Gear ────────────────────────────────────────────────────────────────

    fn all_gear(i: &Inner) -> GearState {
        let mut all = GearState::default();
        i.gear.values().cloned().for_each(|g| all.take(g));
        all
    }
    /// On the clock: whose copy of a system is the one everybody sees.
    fn owner(i: &Inner, s: gear::System) -> Option<String> {
        let mut best: Option<(&String, &GearState)> = None;
        for (d, g) in i.gear.iter().filter(|(_, g)| g.has(s)) {
            // The same rule as GearState::take.
            if g.up(s) || !best.is_some_and(|b| b.1.up(s)) {
                best = Some((d, g));
            }
        }
        best.map(|b| b.0.clone())
    }

    /// What the next Go will send, and what will be left for a person.
    fn go_will(i: &Inner, now: i64) -> (gear::Sends, gear::Sends) {
        if i.booth.on_go.is_empty() {
            return Default::default();
        }
        // Asked of a copy, so it is always exactly what Go would do.
        let mut b = i.booth.clone();
        b.go_locked_until = 0;
        if b.apply(Command::Go { from: b.at.item_id }, "", true, now).is_err() {
            return Default::default();
        }
        let Some(item) = b.at.item_id.and_then(|id| b.plan.as_ref()?.item(id).cloned()) else { return Default::default() };
        let all = Self::all_gear(i);
        let fires = gear::fires(&b, &all, &item, true);
        let by_hand = gear::by_hand(&b, &all, &item, &fires);
        (fires.into_iter().map(|f| (f.act.system(), f.what)).collect(), by_hand)
    }

    pub fn set_gear(&self, mut setup: GearSetup) -> Result<(), String> {
        // The view never shows the password, so blank means as it was.
        let was = self.lock().me.gear.stream_password.clone();
        if setup.stream_password.is_empty() && !setup.stream.trim().is_empty() {
            setup.stream_password = was.clone();
        }
        // Before taking the lock: a Mac may stop here to ask permission, and
        // the booth can't wait for that.
        if setup.stream_password != was {
            self.cfg.vault.write_stream(&setup.stream_password)?;
        }
        let mut i = self.lock();
        // Another microphone, or another socket, is another level.
        if (&setup.meter, setup.meter_channel) != (&i.me.gear.meter, i.me.gear.meter_channel) {
            setup.meter_offset = None;
        }
        i.me.gear = setup;
        self.save_me(&i);
        self.tell();
        Ok(())
    }

    pub async fn find_inputs(&self) -> Result<(), String> {
        let found = tokio::task::spawn_blocking(d1p_gear::level::inputs).await.map_err(|e| e.to_string())?;
        #[cfg(any(target_os = "macos", windows))]
        {
            let midi = tokio::task::spawn_blocking(d1p_gear::tracks::ports).await.map_err(|e| e.to_string())?;
            self.lock().midi = midi;
        }
        self.lock().inputs = found;
        self.tell();
        Ok(())
    }

    pub async fn find_pictures(&self) -> Result<(), String> {
        // The first look starts NDI listening, which takes a moment to hear anyone.
        let mut found = Ok(vec![]);
        for _ in 0..8 {
            found = tokio::task::spawn_blocking(d1p_gear::ndi::sources).await.map_err(|e| e.to_string())?;
            if !matches!(&found, Ok(f) if f.is_empty()) {
                break;
            }
            tokio::time::sleep(Duration::from_millis(500)).await;
        }
        let mut i = self.lock();
        i.pictures_problem = match &found {
            Ok(f) if f.is_empty() => Some("No NDI cameras were found on this network.".into()),
            Ok(_) => None,
            Err(why) => Some(why.clone()),
        };
        i.pictures = found.unwrap_or_default();
        self.tell();
        Ok(())
    }

    /// A camera's latest picture. Only ones somebody has set up.
    pub async fn camera_picture(&self, source: &str) -> Result<Arc<Vec<u8>>, String> {
        let known = Self::all_gear(&self.lock()).pictures.is_some_and(|p| p.iter().any(|p| p.source == source));
        if !known {
            return no("That camera isn't set up in Gear.");
        }
        let source = source.to_string();
        tokio::task::spawn_blocking(move || d1p_gear::ndi::picture(&source)).await.map_err(|e| e.to_string())?
    }

    #[cfg(not(feature = "hear"))]
    pub async fn get_model(self: &Arc<Self>) -> Result<(), String> {
        no("This version can't listen to singing.")
    }
    #[cfg(feature = "hear")]
    pub async fn get_model(self: &Arc<Self>) -> Result<(), String> {
        {
            let mut i = self.lock();
            if matches!(i.model, Model::Coming(_) | Model::Ready) {
                return Ok(());
            }
            i.model = Model::Coming(0);
        }
        self.tell();
        let me = self.clone();
        let done = d1p_gear::hear::fetch(&self.cfg.dir, move |p| {
            let mut i = me.lock();
            if i.model != Model::Coming(p) {
                i.model = Model::Coming(p);
                drop(i);
                me.tell();
            }
        })
        .await;
        self.lock().model = if done.is_ok() { Model::Ready } else { Model::Missing };
        self.tell();
        done
    }

    /// Follows Playback's MIDI cues, on the computer they come in on.
    #[cfg(any(target_os = "macos", windows))]
    async fn mind_tracks(self: Arc<Self>) {
        use d1p_gear::tracks::{listen, Cue, Listening};
        let mut on: Option<(Listening, String)> = None;
        // An item picked, and waiting for its first slide, as ProPresenter does it.
        // With what was open then.
        let mut picked: Option<(u8, String)> = None;
        let mut tick = interval(Duration::from_millis(300));
        loop {
            let news = match &mut on {
                Some((l, _)) => tokio::select! { n = l.news.recv() => n, _ = tick.tick() => None },
                None => {
                    tick.tick().await;
                    None
                }
            };
            let (port, mode, clock) = {
                let i = self.lock();
                (i.me.gear.tracks.trim().to_string(), i.booth.tracks, now_ms() + i.offset_ms)
            };
            // Listening even when it is off, so Gear can show that cues arrive.
            if on.as_ref().map(|o| o.1.as_str()) != Some(port.as_str()).filter(|p| !p.is_empty()) {
                on = (!port.is_empty()).then(|| (listen(&port), port));
                self.lock().tracks = on.is_some().then(Default::default);
                picked = None;
                continue;
            }
            let Some(news) = news else { continue };
            let cue = {
                let mut i = self.lock();
                let Some(t) = &mut i.tracks else { continue };
                match news {
                    Err(why) => {
                        (t.up, t.problem) = (false, Some(why));
                        continue;
                    }
                    Ok(cue) => {
                        (t.up, t.problem) = (true, None);
                        cue
                    }
                }
            };
            let Some(cue) = cue else { continue };
            let (words, song) = {
                let i = self.lock();
                let s = Self::all_gear(&i).slides.filter(|r| r.up).map(|r| r.data);
                match cue {
                    Cue::Playlist(n) => (format!("Playlist {n}"), None),
                    Cue::Slide(n) => (format!("Slide {n}"), None),
                    Cue::Item(n) => (format!("Item {n}"), s.map(|s| gear::entry_for(&i.booth, &s, n).map(|e| e.name.clone()))),
                }
            };
            if let Cue::Item(n) = cue {
                picked = Some((n, Self::all_gear(&self.lock()).slides.map(|r| r.data.entry).unwrap_or_default()));
            }
            let done = match (cue, mode) {
                (Cue::Slide(n), Follow::On) => self.track_slide(n, &mut picked).await,
                _ => song.clone().map_or(Ok(()), |s| s.map(drop)),
            };
            let mut i = self.lock();
            if let Some(t) = &mut i.tracks {
                t.data.last = words;
                t.data.at = clock;
                if let Some(s) = song {
                    t.data.song = s.unwrap_or_default();
                }
                // Picking a playlist or an item says nothing new about a slide that failed.
                t.data.left = done.err().unwrap_or_default();
            }
        }
    }

    #[cfg(any(target_os = "macos", windows))]
    async fn track_slide(self: &Arc<Self>, number: u8, picked: &mut Option<(u8, String)>) -> Result<(), String> {
        use d1p_gear::slides::Act;
        let mut play = None;
        {
            let i = self.lock();
            let s = Self::all_gear(&i).slides.filter(|r| r.up).ok_or("ProPresenter isn't answering.")?.data;
            // Something has been opened since, by Go or by a person: that is
            // the song now, whatever number Playback gave.
            if picked.as_ref().is_some_and(|p| p.1 != s.entry) {
                *picked = None;
            }
            if let Some((n, _)) = picked {
                // A wrong one stays picked, so none of that song's slides land
                // on the song that is really on. It comes right by itself if
                // Go catches up.
                let e = gear::entry_for(&i.booth, &s, *n)?;
                play = (e.id != s.entry).then(|| e.id.clone());
            }
        }
        if let Some(entry) = &play {
            self.work_gear(GearAct::Slides(Act::Play { entry: entry.clone() })).await?;
        }
        *picked = None;
        if play.is_some() && number == 1 {
            return Ok(());
        }
        self.work_gear(GearAct::Slides(Act::Slide { at: usize::from(number) - 1 })).await
    }

    /// Listens only while it has been switched on, here or from the Tech
    /// Lead's computer, and only on the computer the vocal comes into.
    #[cfg(feature = "hear")]
    async fn mind_singing(self: Arc<Self>) {
        use d1p_gear::hear::{listen, Listening, Song, Tell, MODEL};
        let model = self.cfg.dir.join(MODEL);
        self.lock().model = if model.exists() { Model::Ready } else { Model::Missing };
        let (song, _) = watch::channel(None::<Song>);
        let mut on: Option<(Listening, (String, u16, bool))> = None;
        let mut again = std::time::Instant::now();
        let mut tick = interval(Duration::from_millis(150));
        tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
        loop {
            tick.tick().await;
            let (want, open) = {
                let i = self.lock();
                let want = (i.booth.follow != Follow::Off && i.model == Model::Ready && !i.me.gear.vocal.trim().is_empty()).then(|| (i.me.gear.vocal.clone(), i.me.gear.vocal_channel, i.booth.follow == Follow::On));
                let singing = i.booth.at.phase != Phase::Running || i.booth.at.item_id.and_then(|id| i.booth.plan.as_ref()?.item(id)).is_some_and(|i| {
                    let k = i.kind.to_lowercase();
                    ["song", "worship", "carol", "hymn", "music"].iter().any(|w| k.contains(w))
                });
                // Tracks know exactly where the song is. Two things changing the
                // same slides would fight, so while cues are coming, they win.
                let tracks = i.booth.tracks != Follow::Off && Self::all_gear(&i).tracks.is_some_and(|t| t.up && t.data.at > i.booth.at.started_ms && now_ms() + i.offset_ms - t.data.at < 3 * 60_000);
                let open = if want.is_some() && singing && !tracks { Self::all_gear(&i).slides.filter(|r| r.up).map(|r| Song { deck: r.data.open_id, at: r.data.at.filter(|_| r.data.showing), slides: r.data.slides.into_iter().map(|s| s.text).collect() }) } else { None };
                (want, open.filter(|s| !s.deck.is_empty()))
            };
            song.send_if_modified(|s| { let new = *s != open; if new { *s = open.clone() } new });
            if on.as_ref().map(|o| &o.1) != want.as_ref() {
                on = None;
                if let Some(w) = want.clone().filter(|_| again <= std::time::Instant::now()) {
                    on = Some((listen(&w.0, w.1, model.clone(), song.subscribe(), w.2), w));
                }
            }
            let mut news = vec![];
            if let Some((l, _)) = &mut on {
                while let Ok(t) = l.tells.try_recv() {
                    news.push(t);
                }
            }
            if want.is_none() {
                self.lock().following = None;
                continue;
            }
            let mut change = None;
            {
                let mut i = self.lock();
                let f = i.following.get_or_insert_with(Default::default);
                f.data.song = open.is_some();
                if on.is_some() && f.problem.is_none() {
                    f.up = true;
                }
                for t in news {
                    match t {
                        Tell::Heard { text, slide } => (f.up, f.problem, f.data.heard, f.data.slide) = (true, None, text, slide),
                        Tell::Change { to } => {
                            f.data.to = Some(to);
                            f.data.changes += 1;
                            change = Some(to);
                        }
                        Tell::Problem(why) => {
                            (f.up, f.problem) = (false, Some(why));
                            on = None;
                            again = std::time::Instant::now() + d1p_gear::hear::TRY_AGAIN;
                        }
                    }
                }
            }
            // Only if that is still the song that is up, and it may.
            if let (Some(at), Some((_, true)), Some(_)) = (change, want.map(|w| (w.0, w.2)), &open) {
                let (sent, me) = (self.start_work(GearAct::Slides(d1p_gear::slides::Act::Slide { at })), self.clone());
                // Waited for elsewhere: a request nobody waits for is dropped.
                tokio::spawn(async move {
                    let r = match sent { Ok(h) => h.await, Err(e) => Err(e) };
                    if let (Err(why), Some(f)) = (r, &mut me.lock().following) {
                        (f.up, f.problem) = (false, Some(why));
                    }
                });
            }
        }
    }

    pub fn line_up(&self, reads: f32) -> Result<(), String> {
        let offset = self.gearbox.lock().unwrap_or_else(|e| e.into_inner()).line_up(reads)?;
        let mut i = self.lock();
        i.me.gear.meter_offset = Some(offset);
        self.save_me(&i);
        self.tell();
        Ok(())
    }

    /// A slide's picture, on the computer ProPresenter is set up on.
    pub async fn slide_picture(&self, deck: &str, at: usize) -> Result<Vec<u8>, String> {
        let host = self.lock().me.gear.slides.clone();
        if host.trim().is_empty() {
            return no("ProPresenter isn't set up on this computer.");
        }
        d1p_gear::slides::picture(&host, deck, at).await
    }

    /// On the clock: keeps the loudest ten seconds of each item, for the report.
    fn note_loudness(&self, i: &mut Inner) {
        let Some(item) = i.booth.at.item_id.filter(|_| i.me.role == Role::Clock && i.booth.at.phase == Phase::Running) else { return };
        // The first ten seconds still hold the item before.
        if now_ms() - i.booth.at.started_ms < 10_000 {
            return;
        }
        let Some(l) = Self::all_gear(i).loudness.filter(|r| r.up && r.data.checked) else { return };
        let db = l.data.average as i64;
        if i.booth.loudest.get(&item).is_none_or(|was| db > *was) {
            i.booth.loudest.insert(item, db);
            self.shared_change(i);
        }
    }

    /// Keeps this computer's gear connected, and passes on what it says. Each
    /// computer does its own, so losing the clock cuts nobody off from theirs.
    async fn mind_gear(self: Arc<Self>) {
        let mut tick = interval(Duration::from_millis(200));
        tick.set_missed_tick_behavior(MissedTickBehavior::Delay);
        let mut lit = HashMap::new();
        loop {
            tick.tick().await;
            let (wanted, allowed, sw) = {
                let i = self.lock();
                (i.me.gear.clone(), i.booth.control.contains(&gear::System::Cameras), if i.me.gear.cameras.is_empty() { None } else { Self::all_gear(&i).switcher })
            };
            let (now, hands) = {
                let mut g = self.gearbox.lock().unwrap_or_else(|e| e.into_inner());
                if self.closing.load(std::sync::atomic::Ordering::Relaxed) {
                    return;
                }
                if g.setup != wanted {
                    g.set(wanted);
                }
                let now = g.state();
                (now, self.tally(&g, sw.as_ref(), allowed, &mut lit))
            };
            for h in hands {
                tokio::spawn(h);
            }
            let mut i = self.lock();
            let mut now = now;
            now.following = i.following.clone();
            now.tracks = i.tracks.clone();
            let device = i.me.device.clone();
            let empty = now == GearState::default();
            let same = i.gear.get(&device).map_or(empty, |was| *was == now);
            if !same {
                if empty {
                    i.gear.remove(&device);
                } else {
                    i.gear.insert(device, now);
                }
                i.gear_rev += 1;
                self.tell();
            }
            self.note_loudness(&mut i);
        }
    }

    /// The light on each camera follows the switcher: on the stream, or next.
    fn tally(&self, g: &Gearbox, sw: Option<&d1p_gear::Reading<d1p_gear::atem::Switcher>>, allowed: bool, lit: &mut HashMap<usize, (bool, bool)>) -> Vec<Answer> {
        let cams = g.state().cameras.unwrap_or_default();
        // Only what was really sent counts, so a camera that connects late, or
        // comes back, is told again.
        lit.retain(|n, _| cams.get(*n).is_some_and(|c| c.reading.up));
        let sw = sw.filter(|r| r.up && allowed);
        let mut out = vec![];
        for (n, c) in cams.iter().enumerate().filter(|(_, c)| c.reading.up) {
            let want = sw.map_or((false, false), |s| (c.input == s.data.live || s.data.on_air.contains(&c.input), c.input == s.data.next));
            // Never lit by us: leave its light to whoever did.
            if lit.get(&n).copied() == Some(want) || (sw.is_none() && !lit.contains_key(&n)) {
                continue;
            }
            if let Ok(h) = g.hand(GearAct::Cameras(n, d1p_gear::ptz::Act::Tally { live: want.0, next: want.1 }), None) {
                out.push(h);
                if sw.is_some() { lit.insert(n, want) } else { lit.remove(&n) };
            }
        }
        out
    }

    /// Works a piece of gear, wherever it is plugged in.
    pub async fn work_gear(&self, act: GearAct) -> Result<(), String> {
        self.start_work(act)?.await
    }

    /// Sends it on its way before returning, so that two presses in a row are
    /// carried out in that order. The answer comes later.
    fn start_work(&self, act: GearAct) -> Result<Answer, String> {
        let system = act.system();
        let wait = {
            let i = self.lock();
            let lead = i.me.role == Role::Clock;
            if !lead && !gear::may(i.me.station, system) {
                return no("That is another station's to work.");
            }
            if !i.booth.control.contains(&system) {
                return Err(format!("{} is watch only. The Tech Lead can allow control in Gear.", system.label()));
            }
            let mine = i.gear.get(&i.me.device).is_some_and(|g| g.has(system));
            let (tx, rx) = oneshot::channel();
            if lead {
                match Self::owner(&i, system) {
                    Some(d) if d == i.me.device => None,
                    Some(d) => {
                        let line = i.gear_lines.get(&d).ok_or("That computer has gone.")?;
                        line.send((act.clone(), tx)).map_err(|_| "That computer has gone.")?;
                        Some(rx)
                    }
                    None => return Err(format!("{} isn't set up on any computer that is here.", system.label())),
                }
            } else if mine && (i.gear[&i.me.device].up(system) || !Self::all_gear(&i).up(system)) {
                None
            } else {
                if !i.to_clock.as_ref().is_some_and(|c| c.send((Errand::Work(act.clone()), tx)).is_ok()) {
                    return no("The Tech Lead's computer isn't answering, and that gear is on another computer.");
                }
                Some(rx)
            }
        };
        let Some(rx) = wait else { return self.hand(act) };
        Ok(Box::pin(async move {
            match timeout(Duration::from_secs(5), rx).await {
                Ok(Ok(r)) => r,
                _ => no("That computer didn't answer."),
            }
        }))
    }

    /// Works gear that is plugged in here.
    fn hand(&self, act: GearAct) -> Result<Answer, String> {
        // The ATEM may be on another computer, and decides what cameras may do.
        let sw = if act.system() == gear::System::Cameras { Self::all_gear(&self.lock()).switcher } else { None };
        self.gearbox.lock().unwrap_or_else(|e| e.into_inner()).hand(act, sw.as_ref())
    }

    /// After a Go: sends each system what the new item needs, all at once, and
    /// notes how each went. One failing never stops the others.
    fn fire(self: &Arc<Self>, slides: bool) {
        let list: Vec<(u64, GearAct)> = {
            let mut i = self.lock();
            let mut all = Self::all_gear(&i);
            // A look asked for a moment ago may not show in the reading yet.
            // Without this, a quick Undo thinks there is nothing to put back.
            let now = now_ms();
            i.looks_sent.retain(|_, (_, at)| now - *at < 3000);
            if let Some(l) = &mut all.lights {
                l.data.looks.iter_mut().for_each(|l| if let Some((on, _)) = i.looks_sent.get(&l.id) { l.on = *on });
            }
            let item = i.booth.at.item_id.and_then(|id| i.booth.plan.as_ref()?.item(id).cloned());
            let mut list = item.map(|item| gear::fires(&i.booth, &all, &item, slides)).unwrap_or_default();
            let live = all.switcher.as_ref().filter(|r| r.up).map(|r| r.data.live);
            if slides {
                // Remembered only if this Go changes it.
                i.live_before = live.filter(|_| list.iter().any(|f| f.act.system() == gear::System::Switcher));
            } else {
                // Undo: back to the picture people were watching, which may not
                // be the one in the last item's cue.
                list.retain(|f| f.act.system() != gear::System::Switcher);
                if let (Some(source), Some(r)) = (i.live_before.take(), &all.switcher) {
                    let name = r.data.sources.get(&source).map(|s| s.name.clone()).unwrap_or_default();
                    list.push(gear::Fire { act: GearAct::Switcher(d1p_gear::atem::Act::Show { source, fade_frames: None }), what: format!("Cut back to {name}") });
                }
            }
            i.booth.fired.clear();
            let mut out = vec![];
            for f in list {
                match f.act {
                    GearAct::Lights(d1p_gear::titan::Act::Play { id, .. }) => drop(i.looks_sent.insert(id, (true, now))),
                    GearAct::Lights(d1p_gear::titan::Act::Release { id, .. }) => drop(i.looks_sent.insert(id, (false, now))),
                    _ => {}
                }
                let id = i.booth.id();
                i.booth.fired.push(Fired { id, system: f.act.system(), what: f.what, state: FiredState::Sending, why: String::new() });
                out.push((id, f.act));
            }
            self.shared_change(&mut i);
            out
        };
        for (id, act) in list {
            let me = self.clone();
            let sent = self.start_work(act);
            tokio::spawn(async move {
                let r = match sent { Ok(h) => h.await, Err(e) => Err(e) };
                let mut i = me.lock();
                if let Some(f) = i.booth.fired.iter_mut().find(|f| f.id == id) {
                    f.state = if r.is_ok() { FiredState::Done } else { FiredState::Failed };
                    f.why = r.err().unwrap_or_default();
                    me.shared_change(&mut i);
                }
            });
        }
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
            i.gear_lines.clear();
            let device = i.me.device.clone();
            i.gear.retain(|d, _| *d == device);
            i.gear_rev += 1;
            i.me.was_clock = false;
            i.stand_in_ready = None;
            self.note_myself(&mut i);
            self.shared_change(&mut i);
        }
        let plan = self.clone().keep_plan_fresh();
        // Ending this future (a change of turn) stops all three.
        tokio::select! { _ = plan => {}, _ = self.call_out() => {}, _ = self.check_others() => {} }
    }

    /// Listens whether or not this computer runs the clock, so taking over
    /// never waits for a port, and Windows asks about its firewall on the day
    /// the computer is set up, not in the middle of a service.
    async fn serve(self: Arc<Self>) {
        let mut turn = self.turn.subscribe();
        while self.lock().me.role == Role::New {
            if turn.changed().await.is_err() {
                return;
            }
        }
        loop {
            match listen(self.cfg.port) {
                Ok(l) => {
                    {
                        let mut i = self.lock();
                        if i.me.role == Role::Clock {
                            i.link.problem = None;
                        }
                    }
                    self.tell();
                    let app = Router::new().route("/", get(page)).route("/assets/{*path}", get(asset)).route("/ws", get(socket)).with_state(self.clone());
                    let _ = axum::serve(l, app.into_make_service_with_connect_info::<SocketAddr>()).await;
                }
                Err(e) => {
                    self.lock().link.problem = Some(format!("Other computers can't reach this one: {e}"));
                    self.tell();
                }
            }
            sleep(Duration::from_secs(2)).await;
        }
    }

    /// Calls the other computers directly, for networks that block broadcasts:
    /// if one of them took over while this one was away, this one gives way.
    /// Also finds out now whether the stand-in could be reached if needed.
    async fn check_others(&self) {
        let mut tick = interval(Duration::from_secs(3));
        loop {
            tick.tick().await;
            let others: Vec<(String, bool)> = {
                let i = self.lock();
                i.booth.devices.iter().filter(|d| !d.phone && d.port > 0 && d.id != i.me.device && !d.address.is_empty()).map(|d| (format!("{}:{}", d.address, d.port), d.station == Some(Station::Screen) && d.online)).collect()
            };
            let mut ready = None;
            for (address, stand_in) in others {
                let soon = Duration::from_millis(1200);
                let reached = matches!(timeout(soon, tokio::net::TcpStream::connect(&address)).await, Ok(Ok(_)));
                if stand_in {
                    ready = Some(reached);
                }
                if !reached {
                    continue;
                }
                let Ok(Ok((mut ws, _))) = timeout(soon, tokio_tungstenite::connect_async(format!("ws://{address}/ws"))).await else { continue };
                if let Ok(Some(Ok(m))) = timeout(soon, ws.next()).await {
                    if let Some(FromClock::Hello { clock: Some(b), .. }) = m.to_text().ok().and_then(|t| serde_json::from_str(t).ok()) {
                        if let Ok(a) = address.parse::<SocketAddr>() {
                            self.heard_clock(b, a.ip());
                        }
                    }
                }
            }
            let mut i = self.lock();
            if i.stand_in_ready != ready {
                i.stand_in_ready = ready;
                drop(i);
                self.tell();
            }
        }
    }

    async fn call_out(&self) {
        let Some(port) = self.cfg.beacon_port else { return std::future::pending().await };
        let Ok(socket) = tokio::net::UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0)).await else { return std::future::pending().await };
        let _ = socket.set_broadcast(true);
        let mut tick = interval(Duration::from_secs(1));
        loop {
            tick.tick().await;
            let Some(bytes) = self.beacon().and_then(|b| serde_json::to_vec(&b).ok()) else { continue };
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

    fn beacon(&self) -> Option<Beacon> {
        let i = self.lock();
        if i.me.role != Role::Clock {
            return None;
        }
        let key = i.me.key.as_ref()?;
        let mut b = Beacon { d1p: 1, booth: booth_id(key), device: i.me.device.clone(), name: self.cfg.computer.clone(), term: i.booth.term, port: self.cfg.port, sign: String::new() };
        b.sign = sign(key, &b.words());
        Some(b)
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
            // Should two ever reach the same term, the device settles it, the
            // same way round on both.
            if i.me.role == Role::Clock && (b.term, &b.device) > (i.booth.term, &i.me.device) {
                i.me.role = Role::Follow;
                i.me.was_clock = true;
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

    /// Where the clock might be: heard calling lately, then the last one that
    /// worked, then every computer we know, as any of them may have taken over.
    fn clock_addresses(&self) -> Vec<String> {
        let i = self.lock();
        let now = now_ms();
        let Some(booth) = i.me.key.as_ref().map(|k| booth_id(k)) else { return vec![] };
        let mut heard: Vec<_> = i.heard.values().filter(|(b, _, at)| b.booth == booth && now - at < 5_000).collect();
        heard.sort_by(|a, b| (b.0.term, &b.0.device).cmp(&(a.0.term, &a.0.device)));
        let mut out: Vec<String> = heard.iter().map(|(_, a, _)| a.clone()).collect();
        out.extend(i.me.address.clone());
        out.extend(i.me.known.iter().cloned());
        let mut seen = std::collections::HashSet::new();
        out.retain(|a| seen.insert(a.clone()));
        out
    }

    async fn run_follow(self: Arc<Self>) {
        {
            let mut i = self.lock();
            let problem = i.link.problem.take();
            i.link = Link { since_ms: now_ms(), problem, ..Default::default() };
        }
        let mut turn = 0;
        loop {
            let list = self.clock_addresses();
            if !list.is_empty() {
                let why = self.follow(&list[turn % list.len()]).await;
                let mut i = self.lock();
                // Taken over, or handed the clock, in the meantime.
                if i.me.role != Role::Follow {
                    return;
                }
                i.to_clock = None;
                if i.link.up {
                    i.link = Link { up: false, since_ms: now_ms(), problem: None };
                    turn = 0;
                } else {
                    turn += 1;
                }
                // "Not answering" from one of several guesses isn't news.
                match why {
                    Err(e) if !e.contains("isn't answering") || i.link.problem.is_none() => i.link.problem = Some(e),
                    _ => {}
                }
                drop(i);
                self.tell();
            }
            sleep(Duration::from_millis(700)).await;
        }
    }

    async fn follow(&self, address: &str) -> Result<(), String> {
        let quiet = || "The Tech Lead's computer isn't answering.".to_string();
        let (ws, _) = timeout(Duration::from_millis(1500), tokio_tungstenite::connect_async(format!("ws://{address}/ws"))).await.map_err(|_| quiet())?.map_err(|_| quiet())?;
        let mut beat = interval(Duration::from_secs(1));
        let (mut out, mut inn) = ws.split();
        let say = |m: &ToClock| Out::text(serde_json::to_string(m).unwrap_or_default());
        let mine = random_hex(16);
        let (tx, mut rx) = mpsc::unbounded_channel::<(Errand, Reply)>();
        let (gear_tx, mut gear_rx) = mpsc::unbounded_channel::<(u64, Option<String>)>();
        let mut gear_told: Option<GearState> = None;
        let mut asked: HashMap<u64, Reply> = HashMap::new();
        let mut next = 0u64;
        let mut trusted = false;
        let mut told = None;
        let mut changed = self.changed.subscribe();
        // Kept here, not as a timeout on the line above: this loop goes round
        // for other reasons every second, and each would start it again.
        let mut heard = std::time::Instant::now();
        loop {
            if heard.elapsed() > QUIET {
                return Err(quiet());
            }
            let went = now_ms();
            tokio::select! {
                m = inn.next() => {
                    // The beat below wakes this every second, so a long gap means
                    // this computer was asleep or stuck. Whatever is waiting on
                    // the line is old, the clock's own times included, so none of
                    // it can be trusted or carried out. Hang up and start again.
                    if now_ms() - went > STALE_MS {
                        return no("This computer stopped for a moment. Joining again.");
                    }
                    let m = m.ok_or_else(quiet)?.map_err(|_| quiet())?;
                    heard = std::time::Instant::now();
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
                        FromClock::Hello { nonce, clock } => {
                            let enter = {
                                let i = self.lock();
                                let key = i.me.key.as_ref().ok_or("No booth key.")?;
                                // A clock that was replaced while it was away.
                                if clock.is_some_and(|c| c.term < i.booth.term && signed(key, &c.words(), &c.sign)) {
                                    return no("That computer has an older copy of the service.");
                                }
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
                            if i.me.role != Role::Follow {
                                return Ok(());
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
                            if i.me.role != Role::Follow {
                                return Ok(());
                            }
                            // Never swap a newer service for an older one.
                            if booth.term < i.booth.term {
                                return no("That computer has an older copy of the service.");
                            }
                            i.offset_ms = now - now_ms();
                            i.booth = *booth;
                            i.phones = phones;
                            self.save_booth(&mut i);
                            drop(i);
                            self.tell();
                        }
                        FromClock::Beat { now } if trusted => {
                            let offset = now - now_ms();
                            let moved = {
                                let mut i = self.lock();
                                let moved = (offset - i.offset_ms).abs() > 250;
                                i.offset_ms = offset;
                                moved
                            };
                            // Somebody's clock was put right: the window has to know.
                            if moved {
                                self.tell();
                            }
                        }
                        FromClock::Gear { state } if trusted => {
                            let mut i = self.lock();
                            let device = i.me.device.clone();
                            // Mine stays mine: it is fresher here.
                            i.gear.retain(|d, _| *d == device);
                            i.gear.insert(String::new(), *state);
                            drop(i);
                            self.tell();
                        }
                        FromClock::GearDo { id, act, at } if trusted => {
                            // Allowed by the same list here, whoever asks.
                            let (ok, late) = { let i = self.lock(); (i.booth.control.contains(&act.system()), stale(now_ms() + i.offset_ms, at)) };
                            let hand = if late { no("That came too late, so it was left.") } else if ok { self.hand(act) } else { no("That is watch only.") };
                            let done = gear_tx.clone();
                            tokio::spawn(async move {
                                let error = match hand { Ok(h) => h.await.err(), Err(e) => Some(e) };
                                let _ = done.send((id, error));
                            });
                        }
                        FromClock::CanYou if trusted => out.send(say(&ToClock::CanRun)).await.map_err(|_| quiet())?,
                        FromClock::YouRunIt if trusted => {
                            let mut i = self.lock();
                            if i.me.role != Role::Follow {
                                return Ok(());
                            }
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
                Some((id, error)) = gear_rx.recv() => out.send(say(&ToClock::GearDone { id, error })).await.map_err(|_| quiet())?,
                // A line to a frozen computer can fill up and hold us here too.
                _ = beat.tick() => if trusted { timeout(QUIET, out.send(say(&ToClock::Beat))).await.map_err(|_| quiet())?.map_err(|_| quiet())? },
                Some((cmd, reply)) = rx.recv() => {
                    next += 1;
                    asked.insert(next, reply);
                    let errand = match cmd { Errand::Do(cmd) => ToClock::Do { id: next, cmd }, Errand::Work(act) => ToClock::Work { id: next, act, at: now_ms() + self.lock().offset_ms } };
                    out.send(say(&errand)).await.map_err(|_| quiet())?;
                }
                _ = changed.changed(), if trusted => {
                    // This computer moved to another station, or someone else sat down.
                    let (me, mine) = { let i = self.lock(); ((i.me.station, i.me.person.clone()), i.gear.get(&i.me.device).cloned().unwrap_or_default()) };
                    if gear_told.as_ref() != Some(&mine) {
                        out.send(say(&ToClock::Gear { state: Box::new(mine.clone()) })).await.map_err(|_| quiet())?;
                        gear_told = Some(mine);
                    }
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
            i.gear_lines.remove(id);
            if i.gear.remove(id).is_some() {
                i.gear_rev += 1;
            }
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
        // The online host looks, and can write. Nothing else.
        if d.phone && d.station.is_none() {
            let Command::Say { text, .. } = cmd else { return no("The online host's page can't do that.") };
            i.booth.say_from_host(&d.person, &text, now_ms())?;
            self.shared_change(&mut i);
            return Ok(());
        }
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

    async fn computer(self: &Arc<Self>, ws: &mut WebSocket, device: String) {
        let mut changed = self.changed.subscribe();
        let mut beat = interval(Duration::from_secs(1));
        let mut sent = None;
        let mut sent_gear = None;
        let (line, mut to_work) = mpsc::unbounded_channel::<(GearAct, Reply)>();
        self.lock().gear_lines.insert(device.clone(), line);
        let mut working: HashMap<u64, Reply> = HashMap::new();
        let mut job = 0u64;
        let (worked, mut results) = mpsc::unbounded_channel::<(u64, Option<String>)>();
        let mut asked = false;
        let mut heard = std::time::Instant::now();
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
            let gear = {
                let i = self.lock();
                (sent_gear != Some(i.gear_rev)).then(|| {
                    sent_gear = Some(i.gear_rev);
                    FromClock::Gear { state: Box::new(Self::all_gear(&i)) }
                })
            };
            if let Some(g) = gear {
                if send(ws, &g).await.is_err() {
                    return;
                }
            }
            let wanted = self.lock().hand_to.as_ref().is_some_and(|(d, _)| *d == device);
            if wanted && !asked {
                asked = true;
                if send(ws, &FromClock::CanYou).await.is_err() {
                    return;
                }
            } else if !wanted {
                asked = false;
            }
            // A sleeping computer leaves its socket open. It isn't here.
            if heard.elapsed() > QUIET {
                return;
            }
            tokio::select! {
                Some((act, reply)) = to_work.recv() => {
                    job += 1;
                    working.insert(job, reply);
                    if send(ws, &FromClock::GearDo { id: job, act, at: now_ms() }).await.is_err() {
                        return;
                    }
                }
                Some((id, error)) = results.recv() => if send(ws, &FromClock::Done { id, error }).await.is_err() { return },
                _ = changed.changed() => {}
                _ = beat.tick() => if send(ws, &FromClock::Beat { now: now_ms() }).await.is_err() { return },
                m = receive(ws) => { heard = std::time::Instant::now(); match m {
                    Some(ToClock::Gear { state }) => {
                        let mut i = self.lock();
                        if *state == GearState::default() {
                            i.gear.remove(&device);
                        } else {
                            i.gear.insert(device.clone(), *state);
                        }
                        i.gear_rev += 1;
                        drop(i);
                        self.tell();
                    }
                    Some(ToClock::GearDone { id, error }) => if let Some(r) = working.remove(&id) {
                        let _ = r.send(error.map_or(Ok(()), Err));
                    },
                    Some(ToClock::CanRun) => {
                        let now = self.lock().hand_to.as_ref().is_some_and(|(d, at)| *d == device && at.elapsed() < Duration::from_secs(4));
                        if now && send(ws, &FromClock::YouRunIt).await.is_ok() {
                            self.step_down_for(&device);
                            return;
                        }
                    }
                    Some(ToClock::Do { id, cmd }) => {
                        let error = self.from_afar(&device, cmd).err();
                        if send(ws, &FromClock::Done { id, error }).await.is_err() { return }
                    }
                    Some(ToClock::Work { id, act, at }) => {
                        let station = self.lock().booth.devices.iter().find(|d| d.id == device).and_then(|d| d.station);
                        let sent = if stale(now_ms(), at) { no("That came too late, so it was left.") } else if gear::may(station, act.system()) { self.start_work(act) } else { no("That is another station's to work.") };
                        let worked = worked.clone();
                        tokio::spawn(async move {
                            let r = match sent { Ok(h) => h.await, Err(e) => Err(e) };
                            let _ = worked.send((id, r.err()));
                        });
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
                } },
            }
        }
    }

    /// Where a phone should look if this computer goes quiet.
    fn others(&self, i: &Inner) -> Vec<String> {
        let mut all: Vec<&Device> = i.booth.devices.iter().filter(|d| !d.phone && d.port > 0 && !d.address.is_empty()).collect();
        all.sort_by_key(|d| (!d.online, d.station != Some(Station::Screen)));
        all.iter().map(|d| format!("{}:{}", d.address, d.port)).take(8).collect()
    }

    async fn phone(&self, ws: &mut WebSocket, id: String, host: bool) {
        let mut changed = self.changed.subscribe();
        let mut beat = interval(Duration::from_secs(1));
        let mut sent = None;
        let mut heard = std::time::Instant::now();
        // A few presses at once are fine. A stream of them isn't a person.
        let mut allowance = 10.0f32;
        let mut topped = std::time::Instant::now();
        loop {
            if !self.lock().phones.iter().any(|p| p.id == id) {
                let _ = send(ws, &FromClock::No { why: "This phone is signed out.".into() }).await;
                return;
            }
            let view = {
                let i = self.lock();
                let now = now_ms();
                let stream = if host { Self::all_gear(&i).stream.map(|r| r.up && r.data.live) } else { None };
                (sent != Some((i.booth.rev, stream))).then(|| {
                    sent = Some((i.booth.rev, stream));
                    FromClock::PhoneState { view: Box::new(phone_view(&i.booth, now, self.others(&i), host, stream)), now }
                })
            };
            if let Some(v) = view {
                if send(ws, &v).await.is_err() {
                    return;
                }
            }
            if heard.elapsed() > PHONE_QUIET {
                return;
            }
            tokio::select! {
                _ = changed.changed() => {}
                _ = beat.tick() => if send(ws, &FromClock::Beat { now: now_ms() }).await.is_err() { return },
                m = receive(ws) => { heard = std::time::Instant::now(); match m {
                    Some(ToClock::Do { id: n, cmd }) => {
                        allowance = (allowance + topped.elapsed().as_secs_f32() * 2.0).min(10.0);
                        topped = std::time::Instant::now();
                        let error = if allowance < 1.0 { Some("Slow down a moment.".to_string()) } else { allowance -= 1.0; self.from_afar(&id, cmd).err() };
                        if send(ws, &FromClock::Done { id: n, error }).await.is_err() { return }
                    }
                    Some(_) => {}
                    None => return,
                } },
            }
        }
    }

    /// Shows a number on the phone and waits for the Tech Lead's yes.
    async fn let_phone_in(&self, ws: &mut WebSocket, name: &str, host: bool) -> Option<PhonePass> {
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
                i.waiting.push(WaitingPhone { number: number.clone(), name: name.into(), host, answer: tx });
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
        let p = PhonePass { id: random_hex(8), name: name.into(), digest: digest(&pass), host };
        self.lock().phones.push(p.clone());
        send(ws, &FromClock::PhoneIn { pass }).await.ok()?;
        Some(p)
    }

    async fn serve_socket(self: Arc<Self>, mut ws: WebSocket, from: SocketAddr, same_site: bool, browser: bool) {
        let nonce = random_hex(16);
        if send(&mut ws, &FromClock::Hello { nonce: nonce.clone(), clock: self.beacon() }).await.is_err() {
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
            ToClock::Phone { name, pass, host } => {
                let name: String = name.trim().chars().take(30).collect();
                let known = pass.and_then(|p| {
                    let d = digest(&p);
                    self.lock().phones.iter().find(|x| x.digest == d).cloned()
                });
                let p = match known {
                    Some(p) => p,
                    // A new phone has to have come through our own page.
                    None if !same_site || name.is_empty() => return,
                    None => match self.let_phone_in(&mut ws, &name, host).await {
                        Some(p) => p,
                        None => return,
                    },
                };
                self.came_online(Device { id: p.id.clone(), name: "Phone".into(), station: (!p.host).then_some(Station::Photography), person: p.name.clone(), phone: true, online: true, address: from.ip().to_string(), port: 0 });
                self.phone(&mut ws, p.id.clone(), p.host).await;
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
    // Another booth computer can have a whole deck of slides to tell us about.
    // A web page never does.
    up.max_message_size(if origin.is_empty() { 4 * 1024 * 1024 } else { 64 * 1024 }).on_upgrade(move |ws| {
        let gone = n.turn.subscribe();
        async move {
            let mut gone = gone;
            // Losing the clock hangs up on everyone, so they look for the new one.
            tokio::select! { _ = gone.changed() => {}, _ = n.clone().serve_socket(ws, from, same_site, !origin.is_empty()) => {} }
        }
    })
}

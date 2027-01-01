//! Listens to the lead vocal and says which slide the singer is on. The
//! speech model runs on this computer: nothing is recorded, kept or sent.
//! The deciding is all in `follow.rs`; the speech engine is the one Destiny
//! Subtitles uses.

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};
use tokio::sync::{mpsc, watch};
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

use crate::follow::{words, Follower, Heard, EVERY};
use crate::level::sound;
use crate::resample::Resampler;

const RATE: usize = 16_000;
const WINDOW: usize = RATE * 6;
/// Quieter than this is a band playing in the next room, not a singer.
const QUIET_DB: f32 = -50.0;

/// Whisper's small English model, from the whisper.cpp project (MIT).
pub const MODEL: &str = "listening-model.bin";
const MODEL_URL: &str = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin";
pub const MODEL_BYTES: u64 = 147_964_211;
const MODEL_SHA: &str = "a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002";

/// Fetches the model once. It is checked before it is used, and a half-made
/// download is never mistaken for a whole one.
pub async fn fetch(folder: &Path, progress: impl Fn(u8)) -> Result<(), String> {
    use futures_util::StreamExt;
    use tokio::io::AsyncWriteExt;
    let part = folder.join("listening-model.part");
    let gone = |_| "The download stopped. Check this computer's internet and try again.".to_string();
    let disk = |e: std::io::Error| format!("The model couldn't be saved: {e}");
    let r = reqwest::get(MODEL_URL).await.and_then(reqwest::Response::error_for_status).map_err(gone)?;
    let mut file = tokio::fs::File::create(&part).await.map_err(disk)?;
    let (mut sum, mut got) = (Sha256::new(), 0u64);
    let mut body = r.bytes_stream();
    while let Some(b) = body.next().await {
        let b = b.map_err(gone)?;
        got += b.len() as u64;
        if got > MODEL_BYTES {
            break;
        }
        sum.update(&b);
        file.write_all(&b).await.map_err(disk)?;
        progress((got * 100 / MODEL_BYTES) as u8);
    }
    file.flush().await.map_err(disk)?;
    drop(file);
    let right = got == MODEL_BYTES && format!("{:x}", sum.finalize()) == MODEL_SHA;
    if !right {
        let _ = tokio::fs::remove_file(&part).await;
        return Err("The download didn't arrive whole. Try again.".into());
    }
    tokio::fs::rename(&part, folder.join(MODEL)).await.map_err(disk)
}

/// What is open in ProPresenter. None when nobody should be singing.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Song {
    pub deck: String,
    pub slides: Vec<String>,
    pub at: Option<usize>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Tell {
    /// The last words heard, and the slide they belong to.
    Heard { text: String, slide: Option<usize> },
    Change { to: usize },
    Problem(String),
}

pub struct Listening {
    pub tells: mpsc::UnboundedReceiver<Tell>,
    // Dropping these ends both threads.
    _sound: std::sync::mpsc::Sender<()>,
    _mind: std::sync::mpsc::Sender<()>,
}

/// `lead`: it changes the slides itself, so it can count on its own changes.
pub fn listen(input: &str, channel: u16, model: PathBuf, song: watch::Receiver<Option<Song>>, lead: bool) -> Listening {
    let (tx, tells) = mpsc::unbounded_channel();
    let (sound_on, sound_off) = std::sync::mpsc::channel();
    let (mind_on, mind_off) = std::sync::mpsc::channel();
    let ring: Arc<Mutex<VecDeque<f32>>> = Arc::default();
    let (name, channel, r, t) = (input.to_string(), channel.max(1), ring.clone(), tx.clone());
    std::thread::spawn(move || {
        let bad = t.clone();
        let each = move |rate: f64| {
            let (mut down, mut block) = (Resampler::new(rate as u32, RATE as u32), Vec::with_capacity(1024));
            Box::new(move |x: f32| {
                block.push(if x.is_finite() { x } else { 0.0 });
                if block.len() == 1024 {
                    let new = down.process(&block);
                    block.clear();
                    let mut r = r.lock().unwrap_or_else(|e| e.into_inner());
                    r.extend(new);
                    let extra = r.len().saturating_sub(WINDOW);
                    r.drain(..extra);
                }
            }) as Box<dyn FnMut(f32) + Send>
        };
        sound::take(&name, channel, each, move |why| drop(bad.send(Tell::Problem(why))), &sound_off);
    });
    std::thread::spawn(move || {
        if let Err(why) = think(&model, &ring, song, lead, &tx, &mind_off) {
            let _ = tx.send(Tell::Problem(why));
        }
    });
    Listening { tells, _sound: sound_on, _mind: mind_on }
}

fn think(model: &Path, ring: &Mutex<VecDeque<f32>>, song: watch::Receiver<Option<Song>>, lead: bool, tx: &mpsc::UnboundedSender<Tell>, until: &std::sync::mpsc::Receiver<()>) -> Result<(), String> {
    let mut ears = Ears::load(model)?;
    let start = Instant::now();
    let (mut follower, mut deck, mut slides, mut at) = (Follower::default(), String::new(), vec![], None);
    loop {
        match until.recv_timeout(EVERY) {
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
            _ => return Ok(()),
        }
        let Some(s) = song.borrow().clone() else {
            deck.clear();
            continue;
        };
        let now = start.elapsed().as_secs_f64();
        if s.deck != deck || s.slides != slides {
            follower = Follower::new(&s.slides);
            (deck, slides, at) = (s.deck, s.slides, None);
        }
        // Only a change counts: ProPresenter's answer is a moment behind ours.
        if s.at != at {
            at = s.at;
            if let Some(n) = at {
                follower.moved(n, now);
            }
        }
        if at.is_none() {
            continue;
        }
        let heard = {
            let sound: Vec<f32> = ring.lock().unwrap_or_else(|e| e.into_inner()).iter().copied().collect();
            ears.words(&sound, now)?
        };
        let change = follower.hear(&heard, start.elapsed().as_secs_f64());
        let text = heard.iter().rev().take(8).rev().map(|h| h.word.as_str()).collect::<Vec<_>>().join(" ");
        if tx.send(Tell::Heard { text, slide: follower.place.map(|p| p.0) }).is_err() {
            return Ok(());
        }
        if let Some(to) = change {
            if lead {
                follower.moved(to, start.elapsed().as_secs_f64());
            }
            let _ = tx.send(Tell::Change { to });
        }
    }
}

/// The speech model.
pub struct Ears {
    state: whisper_rs::WhisperState,
    _context: WhisperContext,
    threads: i32,
}
impl Ears {
    pub fn load(model: &Path) -> Result<Ears, String> {
        whisper_rs::install_logging_hooks();
        let context = WhisperContext::new_with_params(model, WhisperContextParameters::default()).map_err(|_| "The listening model couldn't be opened. Get it again in Gear.".to_string())?;
        let state = context.create_state().map_err(|e| format!("This computer couldn't start listening: {e}"))?;
        // Leave some for ProPresenter: the slides matter more than this.
        let threads = std::thread::available_parallelism().map_or(2, |n| (n.get() / 2).clamp(2, 6)) as i32;
        Ok(Ears { state, _context: context, threads })
    }

    /// The words in the last few seconds of `sound` (16 kHz), which ends at `now`.
    pub fn words(&mut self, sound: &[f32], now: f64) -> Result<Vec<Heard>, String> {
        let power = sound.iter().map(|x| x * x).sum::<f32>() / sound.len().max(1) as f32;
        // Given silence, speech models make words up.
        if sound.len() < RATE || 10.0 * power.max(1e-12).log10() < QUIET_DB {
            return Ok(vec![]);
        }
        let mut p = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
        p.set_n_threads(self.threads);
        p.set_language(Some("en"));
        p.set_print_special(false);
        p.set_print_progress(false);
        p.set_print_realtime(false);
        p.set_print_timestamps(false);
        p.set_no_context(true);
        p.set_suppress_blank(true);
        p.set_suppress_nst(true);
        // One segment for each word, so each has its time.
        p.set_token_timestamps(true);
        p.set_max_len(1);
        p.set_split_on_word(true);
        // It is never told the words to expect. It would hear them in anything.
        self.state.full(p, sound).map_err(|e| format!("Listening stopped: {e}"))?;
        let began = now - sound.len() as f64 / RATE as f64;
        let mut out: Vec<Heard> = vec![];
        for s in self.state.as_iter() {
            let text = s.to_str_lossy().map_err(|e| e.to_string())?;
            let t = text.trim();
            if t.starts_with(['[', '(', '<', '♪']) {
                continue;
            }
            let at = began + s.start_timestamp() as f64 / 100.0;
            out.extend(words(t).into_iter().map(|word| Heard { word, at: at.min(now) }));
        }
        Ok(out)
    }
}
/// So the app can wait a moment between tries without guessing.
pub const TRY_AGAIN: Duration = Duration::from_secs(5);

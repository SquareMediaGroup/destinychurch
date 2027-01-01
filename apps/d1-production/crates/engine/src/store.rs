//! Saved copies on disk. Written so a crash can't leave half a file, on a
//! thread of their own so a slow disk never holds up Go, and never thrown away
//! because they couldn't be read.

use std::collections::BTreeMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};

use serde::de::DeserializeOwned;

pub enum Loaded<T> {
    /// There was never a file.
    Nothing,
    Good(T),
    /// The file was damaged and has been put aside. This is the copy from the
    /// last time the app opened, if there is one.
    Damaged(Option<T>),
}

pub fn load<T: DeserializeOwned>(path: &Path) -> Loaded<T> {
    let good = path.with_extension("good.json");
    let read = |p: &Path| fs::read(p).ok().and_then(|b| serde_json::from_slice(&b).ok());
    if !path.exists() {
        return Loaded::Nothing;
    }
    match read(path) {
        Some(v) => {
            let _ = fs::copy(path, &good);
            Loaded::Good(v)
        }
        None => {
            let _ = fs::rename(path, path.with_extension(format!("damaged-{}.json", crate::now_ms())));
            Loaded::Damaged(read(&good))
        }
    }
}

fn write(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let part = path.with_extension("part");
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    // The file holds the booth's key and names: this user only.
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let mut f = options.open(&part)?;
    f.write_all(bytes)?;
    f.sync_all()?;
    fs::rename(&part, path)
}

enum Job {
    Save(PathBuf, Vec<u8>),
    Flush(mpsc::SyncSender<()>),
}

/// Saves in the background. If copies pile up, only the newest is written.
pub struct Saver {
    jobs: mpsc::Sender<Job>,
    failing: Arc<AtomicBool>,
}

impl Default for Saver {
    fn default() -> Self {
        let (jobs, todo) = mpsc::channel::<Job>();
        let failing = Arc::new(AtomicBool::new(false));
        let flag = failing.clone();
        std::thread::spawn(move || {
            while let Ok(first) = todo.recv() {
                let mut newest = BTreeMap::new();
                let mut waiting = vec![];
                for job in std::iter::once(first).chain(todo.try_iter()) {
                    match job {
                        Job::Save(p, b) => drop(newest.insert(p, b)),
                        Job::Flush(done) => waiting.push(done),
                    }
                }
                for (p, b) in newest {
                    let r = write(&p, &b);
                    if let Err(e) = &r {
                        eprintln!("⚠️ couldn't save {}: {e}", p.display());
                    }
                    flag.store(r.is_err(), Ordering::Relaxed);
                }
                for w in waiting {
                    let _ = w.send(());
                }
            }
        });
        Saver { jobs, failing }
    }
}
impl Saver {
    pub fn save(&self, path: PathBuf, value: &impl serde::Serialize) {
        if let Ok(bytes) = serde_json::to_vec(value) {
            let _ = self.jobs.send(Job::Save(path, bytes));
        }
    }
    /// Waits until everything asked for so far is on the disk.
    pub fn flush(&self) {
        let (done, wait) = mpsc::sync_channel(1);
        if self.jobs.send(Job::Flush(done)).is_ok() {
            let _ = wait.recv_timeout(std::time::Duration::from_secs(3));
        }
    }
    pub fn failing(&self) -> bool {
        self.failing.load(Ordering::Relaxed)
    }
}

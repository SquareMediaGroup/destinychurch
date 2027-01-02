//! MultiTracks' Playback, which sends MIDI cues as a song's tracks play. It
//! speaks ProPresenter's own MIDI map, filled in from 0: note 17 (F-1) picks a
//! playlist, 18 (F#-1) an item in it and 19 (G-1) a slide, and the velocity is
//! the number, from 1. Other tracks apps that were set up for ProPresenter
//! (Loop Community's Prime, Ableton Live) send the same.
//!
//! On a Mac, this appears to Playback as a MIDI destination called "D1
//! Production". From an iPad or another Mac it comes in over a network session.

use std::time::Duration;

use midir::{Ignore, MidiInput};
use tokio::sync::mpsc;

/// What to put in Setup for Playback on this same Mac.
pub const HERE: &str = "here";
const NAME: &str = "D1 Production";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Cue {
    Playlist(u8),
    /// Counted the way ProPresenter does: headings are numbered too.
    Item(u8),
    /// Counted in the order the song is sung.
    Slide(u8),
}

/// On any channel, as ProPresenter listens. A velocity of 0 is a note ending.
pub fn read(message: &[u8]) -> Option<Cue> {
    match message {
        [status, note, number @ 1..=127, ..] if status & 0xF0 == 0x90 => match note {
            17 => Some(Cue::Playlist(*number)),
            18 => Some(Cue::Item(*number)),
            19 => Some(Cue::Slide(*number)),
            _ => None,
        },
        _ => None,
    }
}

fn input() -> Result<MidiInput, String> {
    let mut m = MidiInput::new(NAME).map_err(|e| format!("This computer's MIDI isn't working: {e}"))?;
    m.ignore(Ignore::All);
    Ok(m)
}

/// MIDI inputs on this computer, such as "Network Session 1".
pub fn ports() -> Vec<String> {
    let Ok(m) = input() else { return vec![] };
    m.ports().iter().filter_map(|p| m.port_name(p).ok()).collect()
}

pub struct Listening {
    /// Cues, or why there can't be any. `None` means it is listening.
    pub news: mpsc::UnboundedReceiver<Result<Option<Cue>, String>>,
    _on: std::sync::mpsc::Sender<()>,
}

pub fn listen(port: &str) -> Listening {
    let (tx, news) = mpsc::unbounded_channel();
    let (_on, off) = std::sync::mpsc::channel::<()>();
    let port = port.to_string();
    std::thread::spawn(move || loop {
        let why = match open(&port, tx.clone()) {
            Ok(held) => {
                let _ = tx.send(Ok(None));
                // A cable or a network session can go without a word.
                loop {
                    match off.recv_timeout(Duration::from_secs(2)) {
                        Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {}
                        _ => return drop(held),
                    }
                    if port != HERE && !ports().contains(&port) {
                        break format!("The MIDI input \"{port}\" has gone. Check the cable or the network session.");
                    }
                }
            }
            Err(why) => why,
        };
        if tx.send(Err(why)).is_err() || off.recv_timeout(Duration::from_secs(3)) != Err(std::sync::mpsc::RecvTimeoutError::Timeout) {
            return;
        }
    });
    Listening { news, _on }
}

type Out = mpsc::UnboundedSender<Result<Option<Cue>, String>>;
fn heard(_: u64, message: &[u8], tx: &mut Out) {
    if let Some(c) = read(message) {
        let _ = tx.send(Ok(Some(c)));
    }
}

fn open(port: &str, tx: Out) -> Result<midir::MidiInputConnection<Out>, String> {
    let m = input()?;
    if port == HERE {
        return here(m, tx);
    }
    let p = m.ports().into_iter().find(|p| m.port_name(p).is_ok_and(|n| n == port)).ok_or(format!("The MIDI input \"{port}\" isn't on this computer now."))?;
    m.connect(&p, NAME, heard, tx).map_err(|e| format!("\"{port}\" wouldn't open: {e}"))
}

#[cfg(unix)]
fn here(m: MidiInput, tx: Out) -> Result<midir::MidiInputConnection<Out>, String> {
    use midir::os::unix::VirtualInput;
    m.create_virtual(NAME, heard, tx).map_err(|e| format!("This Mac wouldn't make a MIDI destination: {e}"))
}
#[cfg(not(unix))]
fn here(_: MidiInput, _: Out) -> Result<midir::MidiInputConnection<Out>, String> {
    Err("Playback doesn't run on Windows. Pick the MIDI input it comes in on.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_playback_sends() {
        assert_eq!(read(&[0x90, 17, 2]), Some(Cue::Playlist(2)));
        assert_eq!(read(&[0x95, 18, 4]), Some(Cue::Item(4)), "any channel");
        assert_eq!(read(&[0x90, 19, 1]), Some(Cue::Slide(1)));
        for other in [&[0x90, 19, 0][..], &[0x80, 19, 64], &[0xB0, 19, 3], &[0x90, 60, 3], &[0xF8], &[0x90, 19], &[]] {
            assert_eq!(read(other), None, "{other:?}");
        }
    }
}

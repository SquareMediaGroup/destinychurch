//! How loud the room is, from a measuring microphone plugged into this
//! computer. A-weighted, the way noise limits are written. Nothing is
//! recorded or kept: each block of sound becomes one number and is dropped.

use serde::{Deserialize, Serialize};
use tokio::sync::mpsc;
use tokio::time::{sleep, timeout, Duration};

use crate::{open, Connection, Line};

/// Ten seconds of half-second blocks: long enough not to jump at a cymbal.
const AVERAGE: usize = 20;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Level {
    /// Decibels below the most the input can take. Not loudness until a real
    /// meter has said how the two line up.
    pub raw: f32,
    /// The same, averaged by energy over ten seconds.
    pub average: f32,
    /// The input is being driven too hard, so the number is too low.
    pub clipping: bool,
    /// Not one bit of sound. A real microphone always has a little noise, so
    /// the computer is handing us nothing.
    pub silent: bool,
}

pub type Meter = Connection<Level, ()>;

/// One first-order step of the filter.
struct Step {
    b: [f64; 2],
    a: f64,
    x: f64,
    y: f64,
}
impl Step {
    fn new(hz: f64, rate: f64, high: bool) -> Step {
        let w = (std::f64::consts::PI * hz.min(rate * 0.45) / rate).tan();
        let a = (w - 1.0) / (w + 1.0);
        let b = if high { [1.0 / (1.0 + w), -1.0 / (1.0 + w)] } else { [w / (1.0 + w); 2] };
        Step { b, a, x: 0.0, y: 0.0 }
    }
    fn run(&mut self, x: f64) -> f64 {
        let y = self.b[0] * x + self.b[1] * self.x - self.a * self.y;
        (self.x, self.y) = (x, y);
        y
    }
}

/// A-weighting, IEC 61672: ears hear bass less than a microphone does.
pub struct Ears {
    steps: [Step; 6],
    gain: f64,
}
impl Ears {
    pub fn new(rate: f64) -> Ears {
        let step = |hz, high| Step::new(hz, rate, high);
        let fresh = || [step(20.598997, true), step(20.598997, true), step(107.65265, true), step(737.86223, true), step(12194.217, false), step(12194.217, false)];
        // By definition it changes nothing at 1 kHz, so measure it there.
        let mut try_out = Ears { steps: fresh(), gain: 1.0 };
        let n = rate as usize;
        let mut power = 0.0;
        for i in 0..n {
            let y = try_out.hear((2.0 * std::f64::consts::PI * 1000.0 * i as f64 / rate).sin());
            if i > n / 2 {
                power += y * y;
            }
        }
        Ears { steps: fresh(), gain: (0.5 / (power / (n / 2) as f64)).sqrt() }
    }
    pub fn hear(&mut self, x: f64) -> f64 {
        self.steps.iter_mut().fold(x * self.gain, |x, s| s.run(x))
    }
}

/// Turns sound into a level every half second.
pub struct Listener {
    ears: Ears,
    block: usize,
    n: usize,
    power: f64,
    clipped: usize,
    silent: bool,
    past: std::collections::VecDeque<f64>,
}
impl Listener {
    pub fn new(rate: f64) -> Listener {
        Listener { ears: Ears::new(rate), block: (rate / 2.0) as usize, n: 0, power: 0.0, clipped: 0, silent: true, past: Default::default() }
    }
    pub fn hear(&mut self, x: f32) -> Option<Level> {
        // One broken number would otherwise stay in the filter for good.
        let x = if x.is_finite() { x } else { 0.0 };
        let y = self.ears.hear(f64::from(x));
        self.silent &= x == 0.0;
        self.power += y * y;
        self.clipped += usize::from(x.abs() > 0.999);
        self.n += 1;
        if self.n < self.block {
            return None;
        }
        let p = self.power / self.n as f64;
        self.past.push_back(p);
        if self.past.len() > AVERAGE {
            self.past.pop_front();
        }
        // +3 so that a full-scale sine reads 0, as meters do.
        let db = |p: f64| ((10.0 * p.max(1e-12).log10() + 3.0103) * 10.0).round() as f32 / 10.0;
        let out = Level { raw: db(p), average: db(self.past.iter().sum::<f64>() / self.past.len() as f64), clipping: self.clipped > 2, silent: self.silent };
        (self.n, self.power, self.clipped, self.silent) = (0, 0.0, 0, true);
        Some(out)
    }
}

/// `input` is the device's name, or "default". `channel` counts from 1.
pub fn connect(input: &str, channel: u16) -> Meter {
    let (input, channel) = (input.to_string(), channel.max(1));
    open(move |line| run(input, channel, line))
}

async fn run(input: String, channel: u16, line: Line<Level, ()>) {
    loop {
        let (tx, mut rx) = mpsc::unbounded_channel::<Result<Level, String>>();
        // Held for as long as we listen: letting go of it closes the input.
        let (_hold, until) = std::sync::mpsc::channel::<()>();
        let name = input.clone();
        std::thread::spawn(move || listen(&name, channel, tx, until));
        let why = loop {
            match timeout(Duration::from_secs(5), rx.recv()).await {
                Ok(Some(Ok(l))) => line.heard(&l),
                Ok(Some(Err(why))) => break why,
                _ => break "The measuring microphone has gone quiet. Check it is plugged in, and that this app may use the microphone.".into(),
            }
        };
        line.lost(why);
        sleep(Duration::from_secs(3)).await;
    }
}

fn listen(name: &str, channel: u16, tx: mpsc::UnboundedSender<Result<Level, String>>, until: std::sync::mpsc::Receiver<()>) {
    let bad = tx.clone();
    let each = move |rate: f64| {
        let mut l = Listener::new(rate);
        Box::new(move |x: f32| {
            if let Some(level) = l.hear(x) {
                let _ = tx.send(Ok(level));
            }
        }) as Box<dyn FnMut(f32) + Send>
    };
    sound::take(name, channel, each, move |why| drop(bad.send(Err(why))), &until);
}

/// One channel of one sound input, a number at a time.
#[cfg(any(target_os = "macos", windows))]
pub(crate) mod sound {
    use std::sync::mpsc::Receiver;

    use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
    use cpal::{FromSample, Sample, SampleFormat, SizedSample};

    pub fn inputs() -> Vec<String> {
        cpal::default_host().input_devices().map(|d| d.filter_map(|d| d.name().ok()).collect()).unwrap_or_default()
    }

    /// Development only: a sound file at the speed it would be sung, over and over.
    #[cfg(debug_assertions)]
    fn play(path: &str, mut each: Each, until: &Receiver<()>) {
        let Ok(all) = std::fs::read(path) else { return };
        for bit in all.chunks_exact(4 * 1600).cycle() {
            bit.chunks_exact(4).for_each(|b| each(f32::from_le_bytes([b[0], b[1], b[2], b[3]])));
            if until.recv_timeout(std::time::Duration::from_millis(100)) != Err(std::sync::mpsc::RecvTimeoutError::Timeout) {
                return;
            }
        }
    }

    type Each = Box<dyn FnMut(f32) + Send>;
    fn start<S: SizedSample>(d: &cpal::Device, c: &cpal::StreamConfig, channel: u16, mut each: Each, bad: impl Fn(String) + Send + 'static) -> Result<cpal::Stream, cpal::BuildStreamError>
    where
        f32: FromSample<S>,
    {
        let (wide, at) = (usize::from(c.channels), usize::from(channel - 1));
        d.build_input_stream(c, move |data: &[S], _: &_| data.chunks_exact(wide).for_each(|f| each(f32::from_sample(f[at]))), move |e| bad(format!("The sound input stopped: {e}")), None)
    }

    /// Runs until the other end of `until` is dropped. `each` is made once the
    /// input's rate is known.
    pub fn take(name: &str, channel: u16, each: impl FnOnce(f64) -> Each, bad: impl Fn(String) + Send + Clone + 'static, until: &Receiver<()>) {
        #[cfg(debug_assertions)]
        if let Some(path) = name.strip_prefix("file:") {
            return play(path, each(16_000.0), until);
        }
        let b = bad.clone();
        let go = move || -> Result<cpal::Stream, String> {
            let host = cpal::default_host();
            let d = if name == "default" { host.default_input_device() } else { host.input_devices().ok().and_then(|mut d| d.find(|d| d.name().is_ok_and(|n| n == name))) };
            let d = d.ok_or(format!("The sound input \"{name}\" isn't plugged in."))?;
            let c = d.default_input_config().map_err(|_| "This computer won't let the app listen to that input.".to_string())?;
            if channel > c.channels() {
                return Err(format!("That input has {} channels, so there is no channel {channel}.", c.channels()));
            }
            let (format, c) = (c.sample_format(), c.config());
            let each = each(f64::from(c.sample_rate.0));
            let s = match format {
                SampleFormat::F32 => start::<f32>(&d, &c, channel, each, b),
                SampleFormat::I16 => start::<i16>(&d, &c, channel, each, b),
                SampleFormat::I32 => start::<i32>(&d, &c, channel, each, b),
                SampleFormat::U16 => start::<u16>(&d, &c, channel, each, b),
                _ => return Err("That input sends sound in a way the app can't read.".into()),
            }
            .map_err(|e| format!("That input wouldn't start: {e}"))?;
            s.play().map_err(|e| format!("That input wouldn't start: {e}"))?;
            Ok(s)
        };
        match go() {
            Ok(_stream) => drop(until.recv()),
            Err(why) => bad(why),
        }
    }
}
#[cfg(not(any(target_os = "macos", windows)))]
pub(crate) mod sound {
    pub fn inputs() -> Vec<String> {
        vec![]
    }
    pub fn take(_: &str, _: u16, _: impl FnOnce(f64) -> Box<dyn FnMut(f32) + Send>, bad: impl Fn(String) + Send + Clone + 'static, _: &std::sync::mpsc::Receiver<()>) {
        bad("Listening works on a Mac or Windows.".into());
    }
}
/// The sound inputs on this computer.
pub use sound::inputs;

#[cfg(test)]
mod tests {
    use super::*;

    fn level(hz: f64, size: f64, rate: f64) -> f32 {
        let mut l = Listener::new(rate);
        (0..rate as usize * 2).filter_map(|i| l.hear((size * (2.0 * std::f64::consts::PI * hz * i as f64 / rate).sin()) as f32)).last().unwrap().raw
    }

    #[test]
    fn hears_like_an_ear() {
        for rate in [44100.0, 48000.0, 96000.0] {
            // The published A-weighting table.
            for (hz, want, slack) in [(1000.0, 0.0, 0.1), (100.0, -19.1, 0.3), (50.0, -30.2, 0.4), (500.0, -3.2, 0.2), (4000.0, 1.0, 0.4), (8000.0, -1.1, 1.5)] {
                let got = level(hz, 1.0, rate);
                assert!((got - want).abs() <= slack, "{hz} Hz at {rate}: {got}, should be {want}");
            }
        }
        assert!((level(1000.0, 0.1, 48000.0) + 20.0).abs() < 0.1, "a tenth of the size is 20 dB less");
    }

    #[test]
    fn averages_energy_not_numbers() {
        let mut l = Listener::new(48000.0);
        let mut last = Level::default();
        for i in 0..48000 * 10 {
            let size = if i < 48000 * 5 { 0.0 } else { 0.5 };
            if let Some(x) = l.hear((size * (2.0 * std::f64::consts::PI * 1000.0 * f64::from(i) / 48000.0).sin()) as f32) {
                last = x;
            }
        }
        // Half the time silent is 3 dB less, not half the number.
        assert!((last.average - (last.raw - 3.0)).abs() < 0.2, "{last:?}");
    }
}

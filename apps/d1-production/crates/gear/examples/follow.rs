//! Development only: runs a sound file through the listener as if it were
//! live, and says when it would change slides.
//!
//!   cargo run --release --features hear --example follow -- model.bin sound.f32 slides.txt
//!
//! The sound is raw 32-bit floats, 16 kHz, one channel. Slides are split by a
//! line with only "-" on it.

use std::path::Path;
use std::time::Instant;

use d1p_gear::follow::{Follower, EVERY};
use d1p_gear::hear::Ears;

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let sound: Vec<f32> = std::fs::read(&a[1]).unwrap().chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    let slides: Vec<String> = std::fs::read_to_string(&a[2]).unwrap().split("\n-\n").map(String::from).collect();
    let mut ears = Ears::load(Path::new(&a[0])).unwrap();
    let mut f = Follower::new(&slides);
    f.moved(0, 0.0);
    let (rate, mut now, mut slowest) = (16_000.0, 1.0, 0.0f64);
    while now < sound.len() as f64 / rate {
        let to = (now * rate) as usize;
        let t = Instant::now();
        let heard = ears.words(&sound[to.saturating_sub(96_000)..to], now).unwrap();
        // What took time to work out arrives late, as it would live.
        let took = t.elapsed().as_secs_f64();
        slowest = slowest.max(took);
        let said = heard.iter().map(|h| h.word.as_str()).collect::<Vec<_>>().join(" ");
        let change = f.hear(&heard, now + took);
        println!("{now:5.1}  slide {:?}  {said}", f.place.map(|p| p.0 + 1));
        if let Some(n) = change {
            println!("{now:5.1}  >>> slide {}", n + 1);
            f.moved(n, now + took);
        }
        now += EVERY.as_secs_f64();
    }
    println!("slowest look: {slowest:.2} s");
}

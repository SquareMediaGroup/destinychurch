//! Development only: every pretend system at once, on its own port, to try the
//! app at home. Type these into Setup, under Gear:
//!
//!   cargo run -p d1p-gear --example pretend
//!
//! Then, on this computer: ProPresenter localhost:11025, ATEM localhost:19910,
//! OBS localhost:14455 (password "pretend"), Avolites localhost:14430,
//! GLD localhost:15325, cameras localhost:15002 and localhost:15003.

use std::time::Duration;

use d1p_gear::fake;

#[tokio::main]
async fn main() {
    let _pro = fake::slides::start(11025).await.unwrap();
    let _atem = fake::atem::FakeAtem::start(19910).await.unwrap();
    let _obs = fake::obs::start(14455, "pretend").await.unwrap();
    let _titan = fake::titan::start(14430).await.unwrap();
    let desk = fake::gld::FakeGld::start(15325).await.unwrap();
    let _left = fake::ptz::start(15002).await.unwrap();
    let _right = fake::ptz::start(15003).await.unwrap();
    println!("pretend gear is on");
    // Somebody sets the desk up, so its mutes and faders become known.
    loop {
        for n in 1..=20u8 {
            desk.press_mute(n, n == 16 || n == 20);
            desk.move_fader(n, 90 + n % 9);
        }
        tokio::time::sleep(Duration::from_secs(20)).await;
    }
}

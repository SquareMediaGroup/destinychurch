//! A pretend GLD-80. Like the real one, it says nothing about a mute until it
//! changes, and answers only for names.

use std::sync::{Arc, Mutex};

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::broadcast;

use crate::gld::{mute, Midi};

const NAMES: [&str; 20] = ["Kick", "Snare", "Toms", "OHs", "Bass", "E Gtr", "A Gtr", "Keys", "Pad", "Lead", "BV 1", "BV 2", "BV 3", "Host", "Preach", "Reader", "Mac", "Talkbk", "Hall", "Click"];

pub struct FakeGld {
    pub got: Arc<Mutex<Vec<Vec<u8>>>>,
    pub address: std::net::SocketAddr,
    say: broadcast::Sender<Vec<u8>>,
}
impl FakeGld {
    /// Somebody presses a mute key on the desk.
    pub fn press_mute(&self, input: u8, on: bool) {
        let _ = self.say.send(mute(0, 0x1F + input, on).to_vec());
    }
    pub fn move_fader(&self, input: u8, value: u8) {
        let _ = self.say.send(vec![0xB0, 0x63, 0x1F + input, 0xB0, 0x62, 0x17, 0xB0, 0x06, value]);
    }
    pub fn recall(&self, scene: u16) {
        let _ = self.say.send(vec![0xB0, 0, ((scene - 1) / 128) as u8, 0xC0, ((scene - 1) % 128) as u8]);
    }
    pub async fn start(port: u16) -> std::io::Result<FakeGld> {
        let l = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
        let address = l.local_addr()?;
        let (say, _) = broadcast::channel::<Vec<u8>>(64);
        let got = Arc::new(Mutex::new(vec![]));
        let (s, g) = (say.clone(), got.clone());
        tokio::spawn(async move {
            while let Ok((mut tcp, _)) = l.accept().await {
                let (mut hear, got) = (s.subscribe(), g.clone());
                tokio::spawn(async move {
                    let mut midi = Midi::default();
                    let mut buf = [0u8; 256];
                    loop {
                        tokio::select! {
                            n = tcp.read(&mut buf) => {
                                let Ok(n) = n else { return };
                                if n == 0 { return }
                                for b in &buf[..n] {
                                    let Some(m) = midi.feed(*b) else { continue };
                                    if m[0] == 0xF0 && m.len() == 12 && m[9] == 1 {
                                        let name = match m[10] { 0x10 => "Band", 0x11 => "Vocals", 0x60 => "Main", c => usize::from(c).checked_sub(0x20).and_then(|i| NAMES.get(i)).copied().unwrap_or("") };
                                        let mut r = m[..9].to_vec();
                                        r.extend([2, m[10]]);
                                        r.extend(name.as_bytes());
                                        r.push(0xF7);
                                        if tcp.write_all(&r).await.is_err() { return }
                                    } else if m[0] == 0xF0 && m.len() == 12 && matches!(m[9], 0x04 | 0x07 | 0x0A) {
                                        // Green strips, and 48 volts on snake sockets 1 to 4.
                                        let v = match m[9] { 0x04 => 2, 0x0A if m[10] < 4 => 0x7F, _ => 0 };
                                        let mut r = m[..9].to_vec();
                                        r.extend([m[9] + 1, m[10], v, 0xF7]);
                                        if tcp.write_all(&r).await.is_err() { return }
                                    } else {
                                        got.lock().unwrap().push(m);
                                    }
                                }
                            }
                            Ok(m) = hear.recv() => if tcp.write_all(&m).await.is_err() { return },
                        }
                    }
                });
            }
        });
        Ok(FakeGld { got, address, say })
    }
}

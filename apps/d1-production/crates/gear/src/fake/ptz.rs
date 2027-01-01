//! A pretend Datavideo camera. Keeps every message it was sent.

use std::sync::{Arc, Mutex};

use tokio::io::{AsyncReadExt, AsyncWriteExt};

pub type Got = Arc<Mutex<Vec<Vec<u8>>>>;

pub async fn start(port: u16) -> std::io::Result<(Got, std::net::SocketAddr)> {
    let l = tokio::net::TcpListener::bind(("127.0.0.1", port)).await?;
    let at = l.local_addr()?;
    let got: Got = Arc::default();
    let g = got.clone();
    tokio::spawn(async move {
        while let Ok((mut tcp, _)) = l.accept().await {
            let got = g.clone();
            tokio::spawn(async move {
                loop {
                    let mut len = [0u8; 2];
                    if tcp.read_exact(&mut len).await.is_err() { return }
                    let n = usize::from(u16::from_be_bytes(len));
                    if !(3..=64).contains(&n) { return }
                    let mut body = vec![0u8; n - 2];
                    if tcp.read_exact(&mut body).await.is_err() { return }
                    let asked = body[1] == 0x09;
                    if !asked { got.lock().unwrap().push(body) }
                    let reply: &[u8] = if asked { &[0, 5, 0x90, 0x50, 0xFF] } else { &[0, 5, 0x90, 0x41, 0xFF] };
                    if tcp.write_all(reply).await.is_err() { return }
                }
            });
        }
    });
    Ok((got, at))
}

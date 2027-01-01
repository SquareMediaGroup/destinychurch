//! A Tech Lead computer that freezes says nothing and hangs nothing up. The
//! others must still notice.

mod common;

use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::Arc;
use std::time::{Duration, Instant};

use common::*;
use d1p_engine::model::*;
use tokio::io::{AsyncReadExt, AsyncWriteExt};

/// A line that can be stopped dead in both directions without closing.
async fn line(to: u16, stuck: Arc<AtomicBool>) -> u16 {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let p = l.local_addr().unwrap().port();
    tokio::spawn(async move {
        while let Ok((a, _)) = l.accept().await {
            let Ok(b) = tokio::net::TcpStream::connect(("127.0.0.1", to)).await else { continue };
            let ((mut ar, mut aw), (mut br, mut bw)) = (a.into_split(), b.into_split());
            let (s1, s2) = (stuck.clone(), stuck.clone());
            let wait = |s: Arc<AtomicBool>| async move { while s.load(SeqCst) { tokio::time::sleep(Duration::from_millis(20)).await } };
            tokio::spawn(async move { let mut x = vec![0; 65536]; while let Ok(n) = ar.read(&mut x).await { wait(s1.clone()).await; if n == 0 || bw.write_all(&x[..n]).await.is_err() { break } } });
            tokio::spawn(async move { let mut x = vec![0; 65536]; while let Ok(n) = br.read(&mut x).await { wait(s2.clone()).await; if n == 0 || aw.write_all(&x[..n]).await.is_err() { break } } });
        }
    });
    p
}

#[tokio::test(flavor = "multi_thread")]
async fn a_frozen_tech_lead_is_noticed() {
    let p = port();
    let (lead, _a) = open("Lead", p, folder());
    let (screen, _b) = open("Screen", port(), folder());
    lead.start_booth().unwrap();
    lead.take_plan(plan()).unwrap();
    until("listening", || std::net::TcpStream::connect(("127.0.0.1", p)).is_ok()).await;
    let stuck = Arc::new(AtomicBool::new(false));
    let through = line(p, stuck.clone()).await;
    pair(&lead, &screen, through, Station::Screen).await;
    tokio::time::sleep(Duration::from_secs(1)).await;
    assert!(screen.view().link.up);
    stuck.store(true, SeqCst);
    let t = Instant::now();
    until("noticed", || !screen.view().link.up).await;
    assert!(t.elapsed() < Duration::from_secs(7), "took {:?}", t.elapsed());
    until("may take over", || screen.view().can_take_over).await;
}

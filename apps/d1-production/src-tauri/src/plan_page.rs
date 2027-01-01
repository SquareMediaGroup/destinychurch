//! Opens a plan's public page in a window of its own, as anyone with the link
//! would, and reads the running order the page has loaded.
//!
//! ChurchSuite sometimes checks that a person is there. That window is where
//! they answer it: the app waits, and never answers for them. It reads once,
//! when somebody asks, and the page is given no way to call into the app.

use std::sync::{mpsc, Arc};
use std::time::{Duration, Instant};

use d1p_engine::node::{Node, Role};
use d1p_engine::plan_link;
use serde_json::Value;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};

const WINDOW: &str = "plan-page";
const PATIENCE: Duration = Duration::from_secs(180);

/// Waits for the plan to be on the page, then asks for the same data the page
/// itself drew it from. Surnames and photographs are left behind there.
const READ: &str = r#"(() => {
  try {
    if (!location.pathname.startsWith("/-/plans/") || !document.getElementById("plan-header")) return "";
    if (window.__d1p === undefined) {
      window.__d1p = "";
      fetch(location.pathname.replace(/\/$/, "") + "/json")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((p) => {
          window.__d1p = JSON.stringify({
            name: p.name, date: p.date,
            items: p.items.map((i) => ({
              id: i.id, name: i.name, type_name: i.type_name, duration: i.duration, is_break: i.is_break,
              calculated_time_start: i.calculated_time_start, comment: i.comment, notes: i.notes,
              people: (i.people || []).map((x) => ({ first_name: x.first_name, roles: x.roles })),
            })),
          });
        })
        .catch((e) => { window.__d1p = "failed " + e.message; });
    }
    return window.__d1p;
  } catch (e) { return ""; }
})()"#;

#[tauri::command]
pub async fn open_plan_link(app: AppHandle, node: State<'_, Arc<Node>>, link: String) -> Result<(), String> {
    let node = node.inner().clone();
    if node.view().role != Role::Clock {
        return Err("The plan is opened on the computer that runs the clock.".into());
    }
    let link = plan_link::parse(&link)?;
    if let Some(old) = app.get_webview_window(WINDOW) {
        let _ = old.destroy();
        tokio_sleep(200).await;
    }
    let url = link.url.parse().map_err(|_| "That link doesn't work.".to_string())?;
    let window = WebviewWindowBuilder::new(&app, WINDOW, WebviewUrl::External(url))
        .title("Opening the plan from ChurchSuite")
        .inner_size(900.0, 680.0)
        .center()
        // Only ChurchSuite, and the check it puts in front of itself.
        .on_navigation(|u| u.scheme() == "about" || (u.scheme() == "https" && u.host_str().is_some_and(|h| h.ends_with(".churchsuite.com") || h == "challenges.cloudflare.com")))
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_download(|_, _| false)
        .build()
        .map_err(|e| format!("Couldn't open the plan page: {e}"))?;
    let page = wait_for_plan(&app).await;
    let _ = window.destroy();
    node.take_linked_plan(&link, &page?)
}

async fn wait_for_plan(app: &AppHandle) -> Result<Value, String> {
    let start = Instant::now();
    while start.elapsed() < PATIENCE {
        tokio_sleep(500).await;
        let Some(window) = app.get_webview_window(WINDOW) else {
            return Err("The plan page was closed before the plan could be read.".into());
        };
        let (tx, rx) = mpsc::channel();
        if window.eval_with_callback(READ, move |answer| drop(tx.send(answer))).is_err() {
            continue;
        }
        let answer = tauri::async_runtime::spawn_blocking(move || rx.recv_timeout(Duration::from_secs(3)).unwrap_or_default()).await.unwrap_or_default();
        // The answer is a JSON string holding JSON.
        let text: String = serde_json::from_str(&answer).unwrap_or_default();
        if let Some(why) = text.strip_prefix("failed ") {
            return Err(format!("ChurchSuite wouldn't show that plan ({why}). Check it is published."));
        }
        if !text.is_empty() {
            return serde_json::from_str(&text).map_err(|_| "The plan page made no sense.".to_string());
        }
    }
    Err("The plan page took too long. Check the internet and the link, then try again.".into())
}

async fn tokio_sleep(ms: u64) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(Duration::from_millis(ms))).await;
}

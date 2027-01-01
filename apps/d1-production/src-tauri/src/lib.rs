//! The window around the engine: it passes the page's requests in, and every
//! change back out. All the rules live in `crates/engine`.

mod plan_page;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use d1p_engine::churchsuite::Keys;
use d1p_engine::desk::{ask, Ask};
use d1p_engine::model::Phase;
use d1p_engine::node::{Config, Node, Role, Vault, View, BEACON_PORT, PORT};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

/// The ChurchSuite keys, in the Mac's keychain or Windows' credentials.
struct Keychain;
impl Keychain {
    fn entry() -> Result<keyring::Entry, String> {
        keyring::Entry::new("uk.destinychurch.d1production", "churchsuite").map_err(|e| e.to_string())
    }
}
impl Vault for Keychain {
    fn read(&self) -> Option<Keys> {
        serde_json::from_str(&Self::entry().ok()?.get_password().ok()?).ok()
    }
    fn write(&self, keys: Option<&Keys>) -> Result<(), String> {
        let entry = Self::entry()?;
        match keys {
            Some(k) => entry.set_password(&serde_json::to_string(k).map_err(|e| e.to_string())?),
            None => match entry.delete_credential() {
                Err(keyring::Error::NoEntry) => Ok(()),
                other => other,
            },
        }
        .map_err(|e| format!("This computer couldn't keep the ChurchSuite keys: {e}"))
    }
}

/// Set once someone has said yes to closing during a service.
#[derive(Default)]
struct MayClose(AtomicBool);

#[tauri::command]
fn view(node: State<'_, Arc<Node>>) -> View {
    node.view()
}

#[tauri::command]
async fn ask_node(node: State<'_, Arc<Node>>, ask_for: Ask) -> Result<(), String> {
    let node = node.inner().clone();
    ask(&node, ask_for).await
}

#[tauri::command]
fn close_anyway(app: AppHandle, may: State<'_, MayClose>) {
    may.0.store(true, Ordering::Relaxed);
    app.exit(0);
}

/// Closing the clock mid-service stops the whole booth, so it asks first.
fn hold_open(app: &AppHandle) -> bool {
    let v = app.state::<Arc<Node>>().view();
    let hold = v.role == Role::Clock && v.booth.at.phase == Phase::Running && !app.state::<MayClose>().0.load(Ordering::Relaxed);
    if hold {
        let _ = app.emit("closing", ());
    }
    hold
}

fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let quit = MenuItem::with_id(app, "quit", "Quit D1 Production", true, Some("CmdOrCtrl+Q"))?;
    Menu::with_items(
        app,
        &[
            &Submenu::with_items(app, "D1 Production", true, &[&PredefinedMenuItem::hide(app, None)?, &PredefinedMenuItem::separator(app)?, &quit])?,
            // Without these, copy and paste don't work in the app's boxes. No
            // Undo here: Cmd Z is Undo Go.
            &Submenu::with_items(app, "Edit", true, &[&PredefinedMenuItem::cut(app, None)?, &PredefinedMenuItem::copy(app, None)?, &PredefinedMenuItem::paste(app, None)?, &PredefinedMenuItem::select_all(app, None)?])?,
            &Submenu::with_items(app, "Window", true, &[&PredefinedMenuItem::minimize(app, None)?, &PredefinedMenuItem::fullscreen(app, None)?])?,
        ],
    )
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        // First, so a second copy never opens: two would fight over the clock.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .manage(MayClose::default())
        .invoke_handler(tauri::generate_handler![view, ask_node, close_anyway, plan_page::open_plan_link]);
    // Windows keeps Cut, Copy and Paste without a menu bar.
    #[cfg(target_os = "macos")]
    let builder = builder.menu(menu).on_menu_event(|app, e| {
        if e.id() == "quit" && !hold_open(app) {
            app.exit(0);
        }
    });
    #[cfg(not(target_os = "macos"))]
    let _ = menu;
    builder
        .setup(|app| {
            let files = app.handle().clone();
            let node = Node::new(Config {
                dir: app.path().app_data_dir()?,
                computer: gethostname::gethostname().to_string_lossy().trim_end_matches(".local").replace('-', " "),
                port: PORT,
                beacon_port: Some(BEACON_PORT),
                assets: Arc::new(move |path| files.asset_resolver().get(path.to_string()).map(|a| (a.mime_type, a.bytes))),
                vault: Arc::new(Keychain),
            });
            app.manage(node.clone());
            tauri::async_runtime::spawn(node.clone().run());
            let window = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let mut changes = node.changes();
                while changes.changed().await.is_ok() {
                    let _ = window.emit("view", node.view());
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Closing the plan page is always fine.
                if window.label() == "main" && hold_open(window.app_handle()) {
                    api.prevent_close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("D1 Production couldn't start");
}

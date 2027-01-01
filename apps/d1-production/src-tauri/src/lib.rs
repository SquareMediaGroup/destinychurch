//! The window around the engine: it passes the page's requests in, and every
//! change back out. All the rules live in `crates/engine`.

mod awake;
mod plan_page;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use d1p_engine::churchsuite::Keys;
use d1p_engine::desk::{ask, Ask};
use d1p_engine::model::{Phase, Station};
use d1p_engine::node::{Config, Node, Role, Vault, View, BEACON_PORT, PORT};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

/// The ChurchSuite keys, in the Mac's keychain or Windows' credentials.
struct Keychain;
impl Keychain {
    fn entry() -> Result<keyring::Entry, String> {
        Self::named("churchsuite")
    }
    fn named(what: &str) -> Result<keyring::Entry, String> {
        keyring::Entry::new("uk.destinychurch.d1production", what).map_err(|e| e.to_string())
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
    fn read_stream(&self) -> Option<String> {
        Self::named("obs").ok()?.get_password().ok()
    }
    fn write_stream(&self, password: &str) -> Result<(), String> {
        let entry = Self::named("obs")?;
        if password.is_empty() {
            let _ = entry.delete_credential();
            return Ok(());
        }
        entry.set_password(password).map_err(|e| format!("This computer couldn't keep the OBS password: {e}"))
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
async fn slide_picture(node: State<'_, Arc<Node>>, deck: String, at: usize) -> Result<tauri::ipc::Response, String> {
    let node = node.inner().clone();
    node.slide_picture(&deck, at).await.map(tauri::ipc::Response::new)
}

#[tauri::command]
async fn camera_picture(node: State<'_, Arc<Node>>, source: String) -> Result<tauri::ipc::Response, String> {
    let node = node.inner().clone();
    node.camera_picture(&source).await.map(|p| tauri::ipc::Response::new(p.as_ref().clone()))
}

#[tauri::command]
fn close_anyway(app: AppHandle, may: State<'_, MayClose>) {
    may.0.store(true, Ordering::Relaxed);
    app.state::<Arc<Node>>().close();
    app.exit(0);
}

/// A call this station hasn't answered.
fn unseen_call(v: &View) -> Option<u64> {
    let me = v.station.filter(|s| *s != Station::Lead)?;
    let c = v.booth.call.as_ref()?;
    ((c.to.is_empty() || c.to.contains(&me)) && !c.seen.contains(&me)).then_some(c.id)
}

/// Puts the window over whatever is in front (ProPresenter, OBS, Titan) until
/// the call is answered. It never takes the keyboard: whoever is changing
/// slides carries on.
fn raise(app: &AppHandle, up: bool) {
    let Some(w) = app.get_webview_window("main") else { return };
    if up && w.is_minimized().unwrap_or(false) {
        let _ = w.unminimize();
    }
    let _ = w.set_visible_on_all_workspaces(up);
    let _ = w.set_always_on_top(up);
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
        .invoke_handler(tauri::generate_handler![view, ask_node, close_anyway, plan_page::open_plan_link, slide_picture, camera_picture]);
    // Windows keeps Cut, Copy and Paste without a menu bar.
    #[cfg(target_os = "macos")]
    let builder = builder.menu(menu).on_menu_event(|app, e| {
        if e.id() == "quit" && !hold_open(app) {
            app.state::<Arc<Node>>().close();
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
                let mut raised = None;
                let mut awake = None;
                loop {
                    let view = node.view();
                    if (view.role != Role::New) != awake.is_some() {
                        awake = (view.role != Role::New).then(awake::stay);
                    }
                    let call = unseen_call(&view);
                    if call != raised {
                        raise(&window, call.is_some());
                        raised = call;
                    }
                    let _ = window.emit("view", view);
                    if changes.changed().await.is_err() {
                        return;
                    }
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                // Closing the plan page is always fine.
                if window.label() == "main" {
                    if hold_open(window.app_handle()) {
                        api.prevent_close();
                    } else {
                        window.app_handle().state::<Arc<Node>>().close();
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("D1 Production couldn't start");
}

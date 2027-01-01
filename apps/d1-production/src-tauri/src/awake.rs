//! Keeps the computer and its screen awake while it is part of a booth. An
//! untouched laptop that dozes off mid-sermon would take the clock with it.

/// Held for as long as the computer should stay awake.
pub struct Awake(#[allow(dead_code)] Inner);

#[cfg(target_os = "macos")]
struct Inner(objc2::rc::Retained<objc2::runtime::ProtocolObject<dyn objc2_foundation::NSObjectProtocol>>);
// Only ever kept and dropped, never used from two threads at once.
#[cfg(target_os = "macos")]
unsafe impl Send for Inner {}

#[cfg(target_os = "macos")]
pub fn stay() -> Awake {
    use objc2_foundation::{ns_string, NSActivityOptions, NSProcessInfo};
    // Also stops App Nap, which slows the timers of a window that is covered.
    let what = NSActivityOptions::UserInitiated | NSActivityOptions::IdleDisplaySleepDisabled | NSActivityOptions::LatencyCritical;
    Awake(Inner(NSProcessInfo::processInfo().beginActivityWithOptions_reason(what, ns_string!("Running a service"))))
}
#[cfg(target_os = "macos")]
impl Drop for Inner {
    fn drop(&mut self) {
        unsafe { objc2_foundation::NSProcessInfo::processInfo().endActivity(&self.0) }
    }
}

// Windows ties this to a thread, so one is kept for it.
#[cfg(windows)]
struct Inner(std::sync::mpsc::Sender<()>);
#[cfg(windows)]
pub fn stay() -> Awake {
    use windows_sys::Win32::System::Power::{SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED};
    let (tx, rx) = std::sync::mpsc::channel::<()>();
    std::thread::spawn(move || {
        unsafe { SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED) };
        let _ = rx.recv(); // until the other end is dropped
        unsafe { SetThreadExecutionState(ES_CONTINUOUS) };
    });
    Awake(Inner(tx))
}

#[cfg(not(any(target_os = "macos", windows)))]
struct Inner;
#[cfg(not(any(target_os = "macos", windows)))]
pub fn stay() -> Awake {
    Awake(Inner)
}

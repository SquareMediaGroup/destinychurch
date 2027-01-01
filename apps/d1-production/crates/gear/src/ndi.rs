//! Small moving pictures from cameras over NDI, so Cameras can see what is
//! next before it goes live. Started from Destiny Subtitles' `ndi.rs`.
//!
//! The NDI library is free but may not be shipped with other apps, so it is
//! loaded from wherever its own installer put it, and everything else works
//! without it. Each computer takes the pictures straight from the network:
//! they never pass through the booth's own link.

use std::collections::HashMap;
use std::ffi::{c_char, c_int, c_void, CStr, CString};
use std::ptr;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use libloading::Library;

pub const MISSING: &str = "NDI isn't installed on this computer. Install the free NDI Tools from ndi.video, then open this app again.";
/// Nobody has looked for this long: stop taking the picture.
const UNWATCHED: Duration = Duration::from_secs(4);
/// Ten a second is enough to frame a shot, and light on the network.
const EVERY: Duration = Duration::from_millis(100);
const WIDTH: usize = 480;

#[repr(C)]
#[derive(Clone, Copy)]
struct Source {
    name: *const c_char,
    url: *const c_char,
}
#[repr(C)]
struct FindCreate {
    show_local_sources: bool,
    groups: *const c_char,
    extra_ips: *const c_char,
}
#[repr(C)]
struct RecvCreate {
    source: Source,
    color_format: c_int,
    bandwidth: c_int,
    allow_video_fields: bool,
    recv_name: *const c_char,
}
#[repr(C)]
struct Video {
    xres: c_int,
    yres: c_int,
    fourcc: u32,
    frame_rate_n: c_int,
    frame_rate_d: c_int,
    picture_aspect_ratio: f32,
    frame_format_type: c_int,
    timecode: i64,
    data: *mut u8,
    line_stride_in_bytes: c_int,
    metadata: *const c_char,
    timestamp: i64,
}

const RGBX: c_int = 2;
/// The camera's own small copy, a fraction of the full picture's bandwidth.
const LOWEST: c_int = 0;
const GOT_VIDEO: c_int = 1;
const GOT_ERROR: c_int = 4;

type Create<T> = unsafe extern "C" fn(*const T) -> *mut c_void;
type Destroy = unsafe extern "C" fn(*mut c_void);

struct Ndi {
    find: *mut c_void,
    sources: unsafe extern "C" fn(*mut c_void, *mut u32) -> *const Source,
    recv_create: Create<RecvCreate>,
    recv_destroy: Destroy,
    capture: unsafe extern "C" fn(*mut c_void, *mut Video, *mut c_void, *mut c_void, u32) -> c_int,
    free: unsafe extern "C" fn(*mut c_void, *const Video),
    // Last, so nothing above outlives it.
    _lib: Library,
}
// The NDI library says its finder and receivers may be used from any thread,
// and each receiver here stays on its own.
unsafe impl Send for Ndi {}
unsafe impl Sync for Ndi {}

fn places() -> Vec<String> {
    let mut out: Vec<String> = std::env::var("NDI_LIB").into_iter().collect();
    if cfg!(windows) {
        for v in ["NDI_RUNTIME_DIR_V6", "NDI_RUNTIME_DIR_V5"] {
            out.extend(std::env::var(v).map(|d| format!("{d}\\Processing.NDI.Lib.x64.dll")));
        }
    } else {
        out.extend(["/usr/local/lib/libndi.dylib", "/Library/NDI SDK for Apple/lib/macOS/libndi.dylib", "/Applications/NDI Video Monitor.app/Contents/Frameworks/libndi.dylib", "/Applications/NDI Studio Monitor.app/Contents/Frameworks/libndi.dylib", "/usr/lib/libndi.so.6"].map(String::from));
    }
    out
}

fn load() -> Option<Ndi> {
    // Full paths only: a library found by name could be anybody's.
    let lib = places().iter().filter(|p| std::path::Path::new(p).is_absolute()).find_map(|p| unsafe { Library::new(p).ok() })?;
    unsafe {
        if !(lib.get::<unsafe extern "C" fn() -> bool>(b"NDIlib_initialize\0").ok()?)() {
            return None;
        }
        let find_create: Create<FindCreate> = *lib.get(b"NDIlib_find_create_v2\0").ok()?;
        let find = find_create(&FindCreate { show_local_sources: true, groups: ptr::null(), extra_ips: ptr::null() });
        if find.is_null() {
            return None;
        }
        Some(Ndi {
            find,
            sources: *lib.get(b"NDIlib_find_get_current_sources\0").ok()?,
            recv_create: *lib.get(b"NDIlib_recv_create_v3\0").ok()?,
            recv_destroy: *lib.get(b"NDIlib_recv_destroy\0").ok()?,
            capture: *lib.get(b"NDIlib_recv_capture_v3\0").ok()?,
            free: *lib.get(b"NDIlib_recv_free_video_v2\0").ok()?,
            _lib: lib,
        })
    }
}

/// Loaded once, the first time anybody wants a picture, and kept: NDI finds
/// sources by listening, so the longer it runs the more it knows.
fn ndi() -> Option<&'static Ndi> {
    static NDI: OnceLock<Option<Ndi>> = OnceLock::new();
    NDI.get_or_init(load).as_ref()
}

/// Every NDI source heard of so far. Ask again a few seconds after the first time.
pub fn sources() -> Result<Vec<String>, String> {
    // The list belongs to the finder and the next call replaces it.
    static ONE: Mutex<()> = Mutex::new(());
    let n = ndi().ok_or(MISSING)?;
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let mut count = 0u32;
    unsafe {
        let list = (n.sources)(n.find, &mut count);
        if list.is_null() {
            return Ok(vec![]);
        }
        Ok((0..count as usize).map(|i| CStr::from_ptr((*list.add(i)).name).to_string_lossy().into_owned()).collect())
    }
}

#[derive(Default)]
struct Watch {
    picture: Option<Arc<Vec<u8>>>,
    at: Option<Instant>,
    asked: Option<Instant>,
}
type Watches = Mutex<HashMap<String, Arc<Mutex<Watch>>>>;
fn watches() -> &'static Watches {
    static W: OnceLock<Watches> = OnceLock::new();
    W.get_or_init(Default::default)
}

/// The latest picture as a JPEG. The first ask starts it, so it can take a
/// second or two; not asking for a few seconds stops it.
pub fn picture(source: &str) -> Result<Arc<Vec<u8>>, String> {
    let n = ndi().ok_or(MISSING)?;
    let name = CString::new(source).map_err(|_| "That isn't a source's name.")?;
    let w = {
        let mut all = watches().lock().unwrap_or_else(|e| e.into_inner());
        match all.get(source) {
            Some(w) => w.clone(),
            None if all.len() >= 12 => return Err("Too many pictures at once.".into()),
            None => {
                let w = Arc::new(Mutex::new(Watch { asked: Some(Instant::now()), ..Default::default() }));
                all.insert(source.into(), w.clone());
                let (key, mine) = (source.to_string(), w.clone());
                std::thread::spawn(move || {
                    watch(n, &name, &mine);
                    watches().lock().unwrap_or_else(|e| e.into_inner()).remove(&key);
                });
                w
            }
        }
    };
    let mut w = w.lock().unwrap_or_else(|e| e.into_inner());
    w.asked = Some(Instant::now());
    // An old picture that looks live is worse than none.
    match (&w.picture, w.at) {
        (Some(p), Some(at)) if at.elapsed() < Duration::from_secs(3) => Ok(p.clone()),
        (Some(_), _) => Err("This camera's picture has stopped.".into()),
        _ => Err("Waiting for the picture.".into()),
    }
}

fn watch(n: &Ndi, name: &CStr, w: &Mutex<Watch>) {
    let me = CString::new("D1 Production").expect("no zeros in it");
    let inst = unsafe { (n.recv_create)(&RecvCreate { source: Source { name: name.as_ptr(), url: ptr::null() }, color_format: RGBX, bandwidth: LOWEST, allow_video_fields: false, recv_name: me.as_ptr() }) };
    if inst.is_null() {
        return;
    }
    let mut made = Instant::now() - EVERY;
    while w.lock().is_ok_and(|w| w.asked.is_some_and(|a| a.elapsed() < UNWATCHED)) {
        let mut v: Video = unsafe { std::mem::zeroed() };
        match unsafe { (n.capture)(inst, &mut v, ptr::null_mut(), ptr::null_mut(), 500) } {
            GOT_VIDEO => {
                let jpeg = (made.elapsed() >= EVERY).then(|| unsafe { shrink(&v) }.and_then(|(rgb, x, y)| squash(&rgb, x, y))).flatten();
                unsafe { (n.free)(inst, &v) };
                if let (Some(j), Ok(mut w)) = (jpeg, w.lock()) {
                    made = Instant::now();
                    (w.picture, w.at) = (Some(Arc::new(j)), Some(made));
                }
            }
            GOT_ERROR => std::thread::sleep(Duration::from_millis(200)),
            _ => {}
        }
    }
    unsafe { (n.recv_destroy)(inst) };
}

/// Down to `WIDTH` across, as plain RGB.
///
/// # Safety
/// `v` must be a frame NDI has just given us and not yet taken back.
unsafe fn shrink(v: &Video) -> Option<(Vec<u8>, usize, usize)> {
    let (x, y, stride) = (usize::try_from(v.xres).ok()?, usize::try_from(v.yres).ok()?, usize::try_from(v.line_stride_in_bytes).ok()?);
    let order = match &v.fourcc.to_le_bytes() {
        b"RGBX" | b"RGBA" => [0, 1, 2],
        b"BGRX" | b"BGRA" => [2, 1, 0],
        _ => return None,
    };
    if v.data.is_null() || x == 0 || y == 0 || x > 8192 || y > 8192 || stride < x * 4 {
        return None;
    }
    let all = std::slice::from_raw_parts(v.data, stride * y);
    Some(scale(all, stride, x, y, order))
}

fn scale(all: &[u8], stride: usize, x: usize, y: usize, order: [usize; 3]) -> (Vec<u8>, usize, usize) {
    let w = WIDTH.min(x);
    let h = (y * w / x).max(1);
    let mut out = Vec::with_capacity(w * h * 3);
    for r in 0..h {
        for c in 0..w {
            // The middle of each block is plenty at this size.
            let at = (r * 2 + 1) * y / (h * 2) * stride + (c * 2 + 1) * x / (w * 2) * 4;
            out.extend(order.map(|o| all[at + o]));
        }
    }
    (out, w, h)
}

fn squash(rgb: &[u8], x: usize, y: usize) -> Option<Vec<u8>> {
    let mut out = vec![];
    jpeg_encoder::Encoder::new(&mut out, 70).encode(rgb, x as u16, y as u16, jpeg_encoder::ColorType::Rgb).ok()?;
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_shapes_match_ndis_own() {
        assert_eq!(std::mem::size_of::<Source>(), 16);
        assert_eq!(std::mem::size_of::<FindCreate>(), 24);
        assert_eq!(std::mem::size_of::<RecvCreate>(), 40);
        assert_eq!(std::mem::size_of::<Video>(), 72);
    }

    #[test]
    fn shrinks_without_reading_past_the_end() {
        for (x, y, pad) in [(1920, 1080, 0), (640, 360, 64), (3, 2, 4), (1, 1, 0), (481, 7, 12)] {
            let stride = x * 4 + pad;
            let all: Vec<u8> = (0..stride * y).map(|i| [10, 20, 30, 255][i % stride % 4]).collect();
            let (rgb, w, h) = scale(&all, stride, x, y, [0, 1, 2]);
            assert_eq!(rgb.len(), w * h * 3);
            assert!(rgb.chunks(3).all(|p| p == [10, 20, 30]), "{x}x{y}");
            assert!(squash(&rgb, w, h).unwrap().starts_with(&[0xFF, 0xD8]));
        }
    }

    /// Against the real library, when there is one: run with NDI_LIB set to it.
    #[test]
    fn a_real_picture_over_ndi() {
        if std::env::var("NDI_LIB").is_err() {
            return;
        }
        #[repr(C)]
        struct SendCreate {
            name: *const c_char,
            groups: *const c_char,
            clock_video: bool,
            clock_audio: bool,
        }
        let n = ndi().expect("the library loads");
        let ours = CString::new("D1P test picture").unwrap();
        std::thread::spawn(move || unsafe {
            let create: Create<SendCreate> = *n._lib.get(b"NDIlib_send_create\0").unwrap();
            let send: unsafe extern "C" fn(*mut c_void, *const Video) = *n._lib.get(b"NDIlib_send_send_video_v2\0").unwrap();
            let s = create(&SendCreate { name: ours.as_ptr(), groups: ptr::null(), clock_video: true, clock_audio: false });
            assert!(!s.is_null());
            // Solid orange, so the colours prove the byte order.
            let mut px: Vec<u8> = [245, 128, 33, 255].repeat(1280 * 720);
            let v = Video { xres: 1280, yres: 720, fourcc: u32::from_le_bytes(*b"RGBA"), frame_rate_n: 25, frame_rate_d: 1, picture_aspect_ratio: 0.0, frame_format_type: 1, timecode: i64::MAX, data: px.as_mut_ptr(), line_stride_in_bytes: 1280 * 4, metadata: ptr::null(), timestamp: 0 };
            loop {
                send(s, &v);
            }
        });
        let until = Instant::now() + Duration::from_secs(20);
        let full = loop {
            if let Some(f) = sources().unwrap().into_iter().find(|s| s.contains("D1P test picture")) {
                break f;
            }
            assert!(Instant::now() < until, "never found: {:?}", sources());
            std::thread::sleep(Duration::from_millis(200));
        };
        let jpeg = loop {
            match picture(&full) {
                Ok(p) => break p,
                Err(why) => assert!(Instant::now() < until, "{why}"),
            }
            std::thread::sleep(Duration::from_millis(100));
        };
        assert!(jpeg.starts_with(&[0xFF, 0xD8]) && jpeg.len() > 500);
        if let Ok(to) = std::env::var("NDI_TEST_OUT") {
            std::fs::write(to, jpeg.as_slice()).unwrap();
        }
        // Nobody looking: it lets go of the camera.
        std::thread::sleep(UNWATCHED + Duration::from_secs(1));
        assert!(watches().lock().unwrap().is_empty());
    }
}

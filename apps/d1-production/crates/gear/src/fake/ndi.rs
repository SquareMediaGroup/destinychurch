//! A pretend NDI camera: a plain colour with a bar moving across it, sent with
//! NDI's own library, so only where that is installed.

use std::ffi::{c_char, c_void, CString};
use std::ptr;

use crate::ndi::{library, Create, Video, MISSING};

#[repr(C)]
struct SendCreate {
    name: *const c_char,
    groups: *const c_char,
    clock_video: bool,
    clock_audio: bool,
}

/// Runs until the program ends.
pub fn start(name: &str, colour: [u8; 3]) -> Result<(), String> {
    let lib = library().ok_or(MISSING)?;
    let name = CString::new(name).map_err(|e| e.to_string())?;
    std::thread::spawn(move || unsafe {
        let Ok(create) = lib.get::<Create<SendCreate>>(b"NDIlib_send_create\0") else { return };
        let Ok(send) = lib.get::<unsafe extern "C" fn(*mut c_void, *const Video)>(b"NDIlib_send_send_video_v2\0") else { return };
        // With the clock on, each send waits for its turn: 25 a second.
        let s = create(&SendCreate { name: name.as_ptr(), groups: ptr::null(), clock_video: true, clock_audio: false });
        if s.is_null() {
            return;
        }
        let (x, y) = (1280usize, 720usize);
        let mut px: Vec<u8> = [colour[0], colour[1], colour[2], 255].repeat(x * y);
        for n in 0usize.. {
            let (old, new) = (n * 8 % x, (n + 1) * 8 % x);
            for row in 600..620 {
                px[(row * x + old) * 4..][..32.min((x - old) * 4)].iter_mut().enumerate().for_each(|(i, b)| *b = if i % 4 == 3 { 255 } else { colour[i % 4] });
                px[(row * x + new) * 4..][..32.min((x - new) * 4)].fill(255);
            }
            send(s, &Video { xres: x as i32, yres: y as i32, fourcc: u32::from_le_bytes(*b"RGBA"), frame_rate_n: 25, frame_rate_d: 1, picture_aspect_ratio: 0.0, frame_format_type: 1, timecode: i64::MAX, data: px.as_mut_ptr(), line_stride_in_bytes: (x * 4) as i32, metadata: ptr::null(), timestamp: 0 });
        }
    });
    Ok(())
}

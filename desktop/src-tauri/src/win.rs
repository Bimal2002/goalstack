//! Windows-only helpers.
//!
//! Wallpaper: Windows draws the desktop icons in a window called Progman.
//! Sending it message 0x052C makes Windows create a "WorkerW" layer behind the
//! icons. We put our borderless wallpaper window inside that layer, so it plays
//! behind the icons and in front of the normal wallpaper (the same trick that
//! Lively Wallpaper and Wallpaper Engine use). Windows 11 24H2 moved that layer
//! inside Progman, so both layouts are handled.

use std::ffi::c_void;

use windows::core::{w, PCWSTR, PWSTR};
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, RECT, WPARAM};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::WindowsAndMessaging::{
    FindWindowExW, FindWindowW, GetClassNameW, GetForegroundWindow, GetSystemMetrics, GetWindowRect,
    GetWindowThreadProcessId, SendMessageTimeoutW, SetParent, SetWindowPos, ShowWindow, SystemParametersInfoW,
    SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN, SMTO_NORMAL, SPI_SETDESKWALLPAPER, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOZORDER,
    SWP_NOSIZE, SWP_SHOWWINDOW, SW_MINIMIZE, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS,
};

/// Desktop widgets: make the widget window owned by the desktop (Progman).
/// An owned window always sits just above its owner, and Progman sits at the
/// bottom, so the widget stays on the desktop: behind every app window, above
/// the wallpaper, still clickable, and not hidden by "Show desktop".
pub fn pin_widget_to_desktop(raw_hwnd: isize) -> Result<(), String> {
    use windows::Win32::UI::WindowsAndMessaging::{SetWindowLongPtrW, GWLP_HWNDPARENT, HWND_BOTTOM};
    let hwnd = hwnd_from(raw_hwnd);
    unsafe {
        let progman = FindWindowW(w!("Progman"), PCWSTR::null()).map_err(|e| format!("Progman not found: {e}"))?;
        SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, progman.0 as isize);
        let _ = SetWindowPos(hwnd, Some(HWND_BOTTOM), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }
    Ok(())
}

fn hwnd_from(raw: isize) -> HWND {
    HWND(raw as *mut c_void)
}

/// Put the window `raw_hwnd` behind the desktop icons, covering the given monitor rectangle (physical pixels).
pub fn attach_to_desktop(raw_hwnd: isize, x: i32, y: i32, width: i32, height: i32) -> Result<(), String> {
    let hwnd = hwnd_from(raw_hwnd);
    unsafe {
        let progman = FindWindowW(w!("Progman"), PCWSTR::null()).map_err(|e| format!("Progman not found: {e}"))?;

        // Ask Explorer to create the WorkerW layer behind the icons.
        let mut result: usize = 0;
        SendMessageTimeoutW(progman, 0x052C, WPARAM(0xD), LPARAM(0x1), SMTO_NORMAL, 1000, Some(&mut result));
        SendMessageTimeoutW(progman, 0x052C, WPARAM(0), LPARAM(0), SMTO_NORMAL, 1000, Some(&mut result));

        // Windows 11 24H2 and later: WorkerW is a child of Progman.
        if let Ok(inner) = FindWindowExW(Some(progman), None, w!("WorkerW"), PCWSTR::null()) {
            let defview = FindWindowExW(Some(progman), None, w!("SHELLDLL_DefView"), PCWSTR::null()).ok();
            // Make it a real child window so it can sit between the icons and the WorkerW.
            {
                use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, SetWindowLongPtrW, GWL_STYLE, WS_CHILD, WS_POPUP};
                let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
                SetWindowLongPtrW(hwnd, GWL_STYLE, (style & !(WS_POPUP.0 as isize)) | WS_CHILD.0 as isize);
            }
            SetParent(hwnd, Some(progman)).map_err(|e| format!("SetParent failed: {e}"))?;
            place_in_parent(hwnd, x, y, width, height);
            // Our window goes just below the icons, and the WorkerW below us.
            let _ = SetWindowPos(hwnd, defview, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
            let _ = SetWindowPos(inner, Some(hwnd), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            return Ok(());
        }

        // Older layout: find the top-level WorkerW that holds the icons; the
        // wallpaper layer is the WorkerW right after it.
        let mut target: Option<HWND> = None;
        let mut after: Option<HWND> = None;
        while let Ok(top) = FindWindowExW(None, after, w!("WorkerW"), PCWSTR::null()) {
            if FindWindowExW(Some(top), None, w!("SHELLDLL_DefView"), PCWSTR::null()).is_ok() {
                target = FindWindowExW(None, Some(top), w!("WorkerW"), PCWSTR::null()).ok();
                break;
            }
            after = Some(top);
        }
        let parent = target.unwrap_or(progman);
        SetParent(hwnd, Some(parent)).map_err(|e| format!("SetParent failed: {e}"))?;
        place_in_parent(hwnd, x, y, width, height);
    }
    Ok(())
}

/// Put an attached wallpaper window back between the icons (above) and the WorkerW (below).
/// Showing a window raises it to the top, so this runs after every show.
pub fn lower_below_icons(raw_hwnd: isize) {
    let hwnd = hwnd_from(raw_hwnd);
    unsafe {
        let Ok(progman) = FindWindowW(w!("Progman"), PCWSTR::null()) else { return };
        let Ok(defview) = FindWindowExW(Some(progman), None, w!("SHELLDLL_DefView"), PCWSTR::null()) else { return };
        let _ = SetWindowPos(hwnd, Some(defview), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        if let Ok(inner) = FindWindowExW(Some(progman), None, w!("WorkerW"), PCWSTR::null()) {
            let _ = SetWindowPos(inner, Some(hwnd), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }
    }
}

/// Child window coordinates are relative to the virtual screen's top-left corner.
unsafe fn place_in_parent(hwnd: HWND, x: i32, y: i32, width: i32, height: i32) {
    let vx = GetSystemMetrics(SM_XVIRTUALSCREEN);
    let vy = GetSystemMetrics(SM_YVIRTUALSCREEN);
    let _ = SetWindowPos(hwnd, None, x - vx, y - vy, width, height, SWP_NOACTIVATE | SWP_NOZORDER | SWP_SHOWWINDOW);
}

/// The picture Windows currently uses as the desktop wallpaper.
pub fn current_wallpaper() -> Option<String> {
    let mut buf = [0u16; 1024];
    unsafe {
        SystemParametersInfoW(
            windows::Win32::UI::WindowsAndMessaging::SPI_GETDESKWALLPAPER,
            buf.len() as u32,
            Some(buf.as_mut_ptr() as *mut c_void),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        )
        .ok()?;
    }
    let n = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    let p = String::from_utf16_lossy(&buf[..n]);
    if p.is_empty() { None } else { Some(p) }
}

/// Make Windows use `path` (a full path to a picture) as the desktop wallpaper, and remember it.
pub fn set_system_wallpaper(path: &str) -> Result<(), String> {
    let mut wide: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        SystemParametersInfoW(
            SPI_SETDESKWALLPAPER,
            0,
            Some(wide.as_mut_ptr() as *mut c_void),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0x01 | 0x02), // SPIF_UPDATEINIFILE | SPIF_SENDCHANGE
        )
        .map_err(|e| format!("Windows did not accept the picture: {e}"))
    }
}

/// Repaint the user's own wallpaper so no frozen frame of the animated one is left behind.
/// (Passing no picture here would reset Windows to its default wallpaper, so re-apply the current one.)
pub fn refresh_wallpaper() {
    if let Some(p) = current_wallpaper() {
        let mut wide: Vec<u16> = p.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            let _ = SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, Some(wide.as_mut_ptr() as *mut c_void), SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0));
        }
    }
}

fn class_name(hwnd: HWND) -> String {
    let mut buf = [0u16; 128];
    let n = unsafe { GetClassNameW(hwnd, &mut buf) };
    String::from_utf16_lossy(&buf[..n.max(0) as usize])
}

/// True when the window in front fills its whole monitor (a game, a video, a full-screen app).
pub fn foreground_is_fullscreen() -> bool {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return false;
        }
        let cls = class_name(fg);
        if cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" {
            return false;
        }
        let mut r = RECT::default();
        if GetWindowRect(fg, &mut r).is_err() {
            return false;
        }
        let mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
        let mut mi = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(mon, &mut mi).as_bool() {
            return false;
        }
        let m = mi.rcMonitor;
        r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom
    }
}

pub fn on_battery() -> bool {
    let mut s = SYSTEM_POWER_STATUS::default();
    unsafe {
        if GetSystemPowerStatus(&mut s).is_err() {
            return false;
        }
    }
    // ACLineStatus 0 = unplugged; BatteryFlag 128 = no battery at all.
    s.ACLineStatus == 0 && s.BatteryFlag != 128
}

fn exe_of(hwnd: HWND) -> Option<String> {
    unsafe {
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return None;
        }
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
        let _ = CloseHandle(h);
        if !ok {
            return None;
        }
        let path = String::from_utf16_lossy(&buf[..len as usize]);
        path.rsplit('\\').next().map(|s| s.to_string())
    }
}

/// Website blocking without a browser extension: when a browser is in front, check its window title
/// (the page title) for one of the given site names. Returns (browser exe, matched site). The title is
/// only compared here and never leaves this function.
pub fn foreground_site(sites: &[String]) -> Option<(String, String)> {
    use windows::Win32::UI::WindowsAndMessaging::GetWindowTextW;
    const BROWSERS: [&str; 8] = ["chrome.exe", "msedge.exe", "firefox.exe", "brave.exe", "opera.exe", "vivaldi.exe", "arc.exe", "zen.exe"];
    let fg = unsafe { GetForegroundWindow() };
    if fg.0.is_null() {
        return None;
    }
    let exe = exe_of(fg)?;
    if !BROWSERS.iter().any(|b| exe.eq_ignore_ascii_case(b)) {
        return None;
    }
    let mut buf = [0u16; 512];
    let n = unsafe { GetWindowTextW(fg, &mut buf) };
    if n <= 0 {
        return None;
    }
    let title = String::from_utf16_lossy(&buf[..n as usize]).to_lowercase();
    for site in sites {
        let key = site.trim().to_lowercase();
        let key = key.trim_start_matches("https://").trim_start_matches("www.");
        // "youtube.com" also matches a title that says "YouTube".
        let short = key.split('.').next().unwrap_or("");
        if short.len() >= 3 && title.contains(short) {
            return Some((exe, site.trim().to_string()));
        }
    }
    None
}

pub fn foreground_exe() -> Option<String> {
    let fg = unsafe { GetForegroundWindow() };
    if fg.0.is_null() {
        return None;
    }
    exe_of(fg)
}

pub fn minimize_foreground_if(exe: &str) {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return;
        }
        if exe_of(fg).map(|e| e.eq_ignore_ascii_case(exe)).unwrap_or(false) {
            let _ = ShowWindow(fg, SW_MINIMIZE);
        }
    }
}

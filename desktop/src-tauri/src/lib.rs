//! GoalStack core: data file, tray icon, start with Windows, the wallpaper
//! windows that sit behind the desktop icons, and small Windows helpers
//! (foreground app for the focus guard, full-screen and battery checks).
//! The screens and most logic live in the web code under ../src.

use std::fs;
use std::path::PathBuf;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

mod phone;
mod google;
#[cfg(windows)]
mod win;

const DATA_FILE: &str = "focusup-desk.json";
const KEEP_BACKUPS: usize = 14;

fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Read the saved state (JSON), or None on first run.
#[tauri::command]
fn load_data(app: AppHandle) -> Result<Option<String>, String> {
    let path = data_dir(&app)?.join(DATA_FILE);
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path).map(Some).map_err(|e| e.to_string())
}

/// Save the state safely (write to a temp file, then swap), plus one backup per day.
#[tauri::command]
fn save_data(app: AppHandle, json: String) -> Result<(), String> {
    let dir = data_dir(&app)?;
    let tmp = dir.join(format!("{DATA_FILE}.tmp"));
    fs::write(&tmp, &json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, dir.join(DATA_FILE)).map_err(|e| e.to_string())?;

    let backups = dir.join("backups");
    fs::create_dir_all(&backups).map_err(|e| e.to_string())?;
    let today = chrono::Local::now().format("%Y-%m-%d").to_string();
    let todays = backups.join(format!("{today}.json"));
    if !todays.exists() {
        let _ = fs::write(&todays, &json);
        let mut files: Vec<PathBuf> = fs::read_dir(&backups)
            .map_err(|e| e.to_string())?
            .filter_map(|e| e.ok().map(|e| e.path()))
            .filter(|p| p.extension().map(|x| x == "json").unwrap_or(false))
            .collect();
        files.sort();
        if files.len() > KEEP_BACKUPS {
            for old in &files[..files.len() - KEEP_BACKUPS] {
                let _ = fs::remove_file(old);
            }
        }
    }
    Ok(())
}

#[tauri::command]
fn set_tray_text(app: AppHandle, text: String) {
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_tooltip(Some(text));
    }
}

#[derive(Serialize, Default)]
struct DesktopState {
    fullscreen: bool,
    #[serde(rename = "onBattery")]
    on_battery: bool,
}

/// Used by the wallpaper to pause itself.
#[tauri::command]
fn desktop_state() -> DesktopState {
    #[cfg(windows)]
    {
        DesktopState {
            fullscreen: win::foreground_is_fullscreen(),
            on_battery: win::on_battery(),
        }
    }
    #[cfg(not(windows))]
    {
        DesktopState::default()
    }
}

/// The program name in front, such as "steam.exe". Only the name: never screen content.
#[tauri::command]
fn foreground_app() -> String {
    #[cfg(windows)]
    {
        win::foreground_exe().unwrap_or_default()
    }
    #[cfg(not(windows))]
    {
        String::new()
    }
}

/// Focus guard for websites: if a browser is in front and its page title names one of `sites`,
/// return [browser exe, site]. Only the match is returned, never the title.
#[tauri::command]
fn foreground_site(sites: Vec<String>) -> Option<(String, String)> {
    #[cfg(windows)]
    {
        if sites.len() > 200 {
            return None;
        }
        win::foreground_site(&sites)
    }
    #[cfg(not(windows))]
    {
        let _ = sites;
        None
    }
}

/// Focus guard "Back to work": minimise the distracting app if it is still in front.
#[tauri::command]
fn minimize_foreground(exe: String) {
    #[cfg(windows)]
    win::minimize_foreground_if(&exe);
    #[cfg(not(windows))]
    let _ = exe;
}

/// Set a picture as the real Windows desktop wallpaper. The picture is copied into the app's data
/// folder first, so it stays even if the original is moved, and it stays after GoalStack closes.
#[tauri::command]
fn set_windows_wallpaper(app: AppHandle, path: String) -> Result<(), String> {
    let src = std::path::PathBuf::from(&path);
    let ext = src.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    if !["jpg", "jpeg", "png", "bmp", "webp"].contains(&ext.as_str()) {
        return Err("Choose a JPG, PNG, BMP or WebP picture.".into());
    }
    if !src.is_file() {
        return Err("That picture could not be found.".into());
    }
    // Pictures\GoalStack, not AppData: in the Microsoft Store (MSIX) build, AppData writes are
    // redirected into the package, where Windows' own wallpaper code can't see them.
    let dir = match app.path().picture_dir() {
        Ok(p) => p.join("GoalStack"),
        Err(_) => app.path().app_data_dir().map_err(|e| e.to_string())?.join("wallpaper"),
    };
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    // A new name each time: Windows caches the picture by path.
    if let Ok(rd) = std::fs::read_dir(&dir) {
        for e in rd.flatten() {
            // Only remove our own earlier copies; the folder is the person's Pictures.
            if e.file_name().to_string_lossy().starts_with("goalstack-") {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let dest = dir.join(format!("goalstack-{stamp}.{ext}"));
    std::fs::copy(&src, &dest).map_err(|e| format!("Could not copy the picture: {e}"))?;
    #[cfg(windows)]
    {
        win::set_system_wallpaper(&dest.to_string_lossy())
    }
    #[cfg(not(windows))]
    {
        Ok(())
    }
}

/// Set a still picture made in the app (a GoalStack scene, as a base64 JPEG or PNG) as the Windows wallpaper.
#[tauri::command]
fn set_windows_wallpaper_image(app: AppHandle, data: String, ext: String) -> Result<(), String> {
    use base64::Engine;
    let ext = if ext == "png" { "png" } else { "jpg" };
    let bytes = base64::engine::general_purpose::STANDARD.decode(data.as_bytes()).map_err(|e| format!("Bad picture data: {e}"))?;
    if bytes.len() > 40 * 1024 * 1024 {
        return Err("Picture too large.".into());
    }
    let tmp = app.path().app_data_dir().map_err(|e| e.to_string())?.join(format!("scene-still.{ext}"));
    std::fs::write(&tmp, &bytes).map_err(|e| e.to_string())?;
    let r = set_windows_wallpaper(app, tmp.to_string_lossy().into_owned());
    let _ = std::fs::remove_file(&tmp);
    r
}

/// True when running as the Microsoft Store (MSIX) package: the Store handles updates
/// and start-with-Windows there.
#[tauri::command]
fn is_store_install() -> bool {
    std::env::current_exe()
        .map(|p| p.to_string_lossy().to_ascii_lowercase().contains("\\windowsapps\\"))
        .unwrap_or(false)
}

/// Turn the animated wallpaper on or off: one borderless window per monitor,
/// placed in the desktop layer behind the icons.
#[tauri::command]
// async: building a webview window inside a synchronous command deadlocks on Windows.
async fn wallpaper_set(app: AppHandle, enable: bool) -> Result<(), String> {
    for (label, w) in app.webview_windows() {
        if label.starts_with("wallpaper-") {
            let _ = w.destroy();
        }
    }
    if !enable {
        #[cfg(windows)]
        win::refresh_wallpaper();
        return Ok(());
    }
    let monitors = app.available_monitors().map_err(|e| e.to_string())?;
    for (i, m) in monitors.iter().enumerate() {
        let pos = *m.position();
        let size = *m.size();
        let w = WebviewWindowBuilder::new(
            &app,
            format!("wallpaper-{i}"),
            WebviewUrl::App(format!("index.html#/wallpaper?m={i}").into()),
        )
        .title("GoalStack wallpaper")
        .decorations(false)
        .resizable(false)
        .skip_taskbar(true)
        .focused(false)
        .shadow(false)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
        let _ = w.set_position(tauri::PhysicalPosition::new(pos.x, pos.y));
        let _ = w.set_size(tauri::PhysicalSize::new(size.width, size.height));
        #[cfg(windows)]
        {
            let hwnd = w.hwnd().map_err(|e| e.to_string())?;
            if let Err(e) = win::attach_to_desktop(hwnd.0 as isize, pos.x, pos.y, size.width as i32, size.height as i32) {
                eprintln!("wallpaper: attach failed: {e}");
                return Err(e);
            }
            // Show on the main thread, then lower it below the icons there too: a show queued
            // from this command thread would otherwise run later and raise it above the icons.
            let raw = hwnd.0 as isize;
            let w2 = w.clone();
            let _ = app.run_on_main_thread(move || {
                let _ = w2.show();
                win::lower_below_icons(raw);
            });
            eprintln!("wallpaper: attached monitor {i}");
        }
        #[cfg(not(windows))]
        let _ = w.show();
    }
    Ok(())
}

/// A desktop widget asks to be placed on the desktop layer (behind app windows).
#[tauri::command]
fn widget_to_desktop(window: tauri::WebviewWindow) -> Result<(), String> {
    if !window.label().starts_with("widget-") {
        return Err("only widget windows".into());
    }
    #[cfg(windows)]
    {
        let hwnd = window.hwnd().map_err(|e| e.to_string())?;
        win::pin_widget_to_desktop(hwnd.0 as isize)?;
    }
    Ok(())
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // A second launch just brings the running app forward.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            load_data,
            save_data,
            set_tray_text,
            desktop_state,
            foreground_app,
            minimize_foreground,
            wallpaper_set,
            widget_to_desktop,
            foreground_site,
            set_windows_wallpaper,
            set_windows_wallpaper_image,
            is_store_install,
            google::oauth_start,
            google::oauth_wait,
            google::open_google_signin,
            google::google_load,
            google::google_save,
            phone::phone_reply,
            phone::phone_set_key,
            phone::phone_info,
            phone::phone_set_focus
        ])
        .setup(|app| {
            let open = MenuItem::with_id(app, "open", "Open GoalStack", true, None::<&str>)?;
            let focus = MenuItem::with_id(app, "focus", "Start / pause focus", true, None::<&str>)?;
            let quick = MenuItem::with_id(app, "quick", "Quick add task", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &focus, &quick, &sep, &quit])?;

            let mut tray = TrayIconBuilder::with_id("main")
                .tooltip("GoalStack")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main(app),
                    "focus" => {
                        let _ = app.emit("tray:focus", ());
                    }
                    "quick" => {
                        let _ = app.emit("tray:quickadd", ());
                    }
                    "quit" => {
                        #[cfg(windows)]
                        win::refresh_wallpaper();
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            // Started with Windows: stay in the tray.
            if std::env::args().any(|a| a == "--minimized") {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the main window keeps the app running in the tray, so
            // alarms, the timer, widgets and the wallpaper keep working.
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running GoalStack");
}

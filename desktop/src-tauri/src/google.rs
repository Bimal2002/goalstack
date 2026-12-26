//! Google Drive backup: the parts that need the operating system.
//!
//! Sign-in uses Google's flow for desktop apps: the app opens the person's
//! browser on Google's sign-in page, and Google sends the browser back to a
//! one-time address on this PC (http://127.0.0.1:<port>). We listen on that
//! port just long enough to read the answer. The calls to Google's servers are
//! made from the app's web page, so this file holds no network client.
//!
//! The Google sign-in (client id, secret, refresh token) is stored in its own
//! file, google.json, next to the data file. It is never part of an export or
//! of the data sent to Drive.

use std::fs;
use std::io::{Read, Write};
use std::net::{Ipv4Addr, TcpListener};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

static LISTENER: Mutex<Option<TcpListener>> = Mutex::new(None);
const SECRET_FILE: &str = "google.json";

/// Open a one-time listener on 127.0.0.1 and return its port.
#[tauri::command]
pub fn oauth_start() -> Result<u16, String> {
    let l = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(|e| e.to_string())?;
    let port = l.local_addr().map_err(|e| e.to_string())?.port();
    *LISTENER.lock().unwrap() = Some(l);
    Ok(port)
}

/// Wait (up to 5 minutes) for the browser to come back, and return the query
/// string Google added (code=...&state=...), or the error it reported.
#[tauri::command]
pub async fn oauth_wait() -> Result<String, String> {
    let l = LISTENER.lock().unwrap().take().ok_or("sign-in was not started")?;
    tauri::async_runtime::spawn_blocking(move || wait_for_redirect(l))
        .await
        .map_err(|e| e.to_string())?
}

fn wait_for_redirect(l: TcpListener) -> Result<String, String> {
    l.set_nonblocking(true).map_err(|e| e.to_string())?;
    let deadline = Instant::now() + Duration::from_secs(300);
    loop {
        if Instant::now() > deadline {
            return Err("timed out waiting for Google sign-in".into());
        }
        match l.accept() {
            Ok((mut s, _)) => {
                let _ = s.set_nonblocking(false);
                let _ = s.set_read_timeout(Some(Duration::from_secs(5)));
                let mut buf = [0u8; 8192];
                let n = s.read(&mut buf).unwrap_or(0);
                let req = String::from_utf8_lossy(&buf[..n]);
                let line = req.lines().next().unwrap_or("");
                let path = line.split_whitespace().nth(1).unwrap_or("");
                // Browsers also ask for /favicon.ico; ignore anything without a query.
                let Some((_, query)) = path.split_once('?') else {
                    let _ = s.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                    continue;
                };
                let ok = query.contains("code=");
                let body = format!(
                    "<!doctype html><meta charset=utf-8><title>FocusUp Desk</title><body style=\"font:16px system-ui;background:#0f1218;color:#f3f1ec;display:grid;place-items:center;height:100vh;margin:0\"><div style=\"text-align:center\"><h2 style=\"font-weight:500\">{}</h2><p style=\"color:#8e98ab\">You can close this tab and go back to FocusUp Desk.</p></div>",
                    if ok { "Google Drive is connected" } else { "Sign-in was cancelled" }
                );
                let _ = s.write_all(
                    format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                        body.len(),
                        body
                    )
                    .as_bytes(),
                );
                return Ok(query.to_string());
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(150)),
            Err(e) => return Err(e.to_string()),
        }
    }
}

/// Open Google's sign-in page in the person's default browser.
#[tauri::command]
pub fn open_google_signin(url: String) -> Result<(), String> {
    if !url.starts_with("https://accounts.google.com/") || url.contains('"') || url.contains(' ') {
        return Err("only Google sign-in pages can be opened".into());
    }
    std::process::Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", &url])
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

fn secret_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(SECRET_FILE))
}

#[tauri::command]
pub fn google_load(app: AppHandle) -> Result<Option<String>, String> {
    let p = secret_path(&app)?;
    if !p.exists() {
        return Ok(None);
    }
    fs::read_to_string(p).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn google_save(app: AppHandle, json: String) -> Result<(), String> {
    let p = secret_path(&app)?;
    if json.is_empty() {
        let _ = fs::remove_file(p);
        return Ok(());
    }
    fs::write(p, json).map_err(|e| e.to_string())
}

//! Phone link: a tiny HTTP server on the home network that the GoalStack
//! Android app syncs with. No account and no cloud: the phone finds the PC by
//! the address in the pairing QR code and proves itself with the shared key.
//!
//! The server only accepts connections from private network addresses and
//! only answers two requests:
//!   GET  /ping  -> {"app":"focusup-desk"}
//!   POST /sync  -> header `X-FocusUp-Key: <key>`, JSON body from the phone
//!   POST /focus -> header `X-FocusUp-Key: <key>`; is a focus session running?
//!                  Answered here without the web code, so the phone can ask
//!                  quickly when a short-video app opens.
//!
//! The merge itself happens in the web code (src/lib/phone.ts): this side
//! hands the body to the main window as a `phone:sync` event and waits for
//! its answer from `phone_reply`.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{IpAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::{mpsc, Mutex, OnceLock};
use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

const PREFERRED_PORT: u16 = 47820;
const MAX_BODY: usize = 1_000_000;
const MAX_HEADER: usize = 16 * 1024;

#[derive(Default)]
struct Shared {
    key: Option<String>,
    started: bool,
    port: u16,
    /// Epoch ms when the focus session running on the PC ends (0 = none).
    focus_until: u64,
    /// Focus minutes done on the PC today, and which day that is (YYYY-MM-DD).
    focus_min: u32,
    focus_day: String,
    next: u64,
    pending: HashMap<u64, mpsc::Sender<String>>,
}

fn shared() -> &'static Mutex<Shared> {
    static S: OnceLock<Mutex<Shared>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(Shared::default()))
}

#[derive(Serialize, Clone)]
struct SyncEvent {
    id: u64,
    body: String,
}

/// Start listening in the background (once, from `phone_set_key`).
fn start(app: AppHandle) {
    // Bind before returning, so `phone_info` already knows the port.
    let listener = match TcpListener::bind(("0.0.0.0", PREFERRED_PORT)).or_else(|_| TcpListener::bind(("0.0.0.0", 0))) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("phone link: cannot listen: {e}");
            shared().lock().unwrap().started = false;
            return;
        }
    };
    if let Ok(addr) = listener.local_addr() {
        shared().lock().unwrap().port = addr.port();
    }
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let app = app.clone();
            thread::spawn(move || {
                let _ = handle(&app, stream);
            });
        }
    });
}

fn is_private(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_private() || v4.is_loopback() || v4.is_link_local(),
        IpAddr::V6(v6) => {
            if let Some(v4) = v6.to_ipv4_mapped() {
                return v4.is_private() || v4.is_loopback() || v4.is_link_local();
            }
            let first = v6.segments()[0];
            v6.is_loopback() || (first & 0xfe00) == 0xfc00 || (first & 0xffc0) == 0xfe80
        }
    }
}

/// Compare without stopping at the first difference, so timing does not leak the key.
fn same_key(a: &str, b: &str) -> bool {
    let (a, b) = (a.as_bytes(), b.as_bytes());
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn key_ok(sent: &str) -> bool {
    let expected = shared().lock().unwrap().key.clone();
    matches!(&expected, Some(k) if !k.is_empty() && same_key(k, sent))
}

fn respond(stream: &mut TcpStream, status: &str, body: &str) -> std::io::Result<()> {
    let head = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        body.len()
    );
    stream.write_all(head.as_bytes())?;
    stream.write_all(body.as_bytes())?;
    stream.flush()
}

fn handle(app: &AppHandle, mut stream: TcpStream) -> std::io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(5)))?;
    stream.set_write_timeout(Some(Duration::from_secs(5)))?;
    let peer = stream.peer_addr()?.ip();
    if !is_private(peer) {
        return respond(&mut stream, "403 Forbidden", r#"{"error":"home network only"}"#);
    }

    let mut reader = BufReader::new(stream.try_clone()?);
    let mut line = String::new();
    reader.read_line(&mut line)?;
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or("").to_string();
    let path = parts.next().unwrap_or("").to_string();

    let mut length = 0usize;
    let mut key = String::new();
    let mut header_bytes = 0usize;
    loop {
        let mut h = String::new();
        let n = reader.read_line(&mut h)?;
        header_bytes += n;
        if n == 0 || h == "\r\n" || h == "\n" || header_bytes > MAX_HEADER {
            break;
        }
        if let Some((name, value)) = h.split_once(':') {
            let value = value.trim();
            match name.trim().to_ascii_lowercase().as_str() {
                "content-length" => length = value.parse().unwrap_or(0),
                "x-focusup-key" => key = value.to_string(),
                _ => {}
            }
        }
    }

    match (method.as_str(), path.as_str()) {
        ("GET", "/ping") => respond(&mut stream, "200 OK", r#"{"app":"focusup-desk"}"#),
        ("POST", "/focus") | ("POST", "/sync") if !key_ok(&key) => {
            respond(&mut stream, "401 Unauthorized", r#"{"error":"not paired"}"#)
        }
        ("POST", "/focus") => {
            let (until, min, day) = {
                let g = shared().lock().unwrap();
                (g.focus_until, g.focus_min, g.focus_day.clone())
            };
            let day: String = day.chars().filter(|c| c.is_ascii_digit() || *c == '-').take(10).collect();
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            respond(&mut stream, "200 OK", &format!(r#"{{"focusUntil":{until},"now":{now},"focusMin":{min},"day":"{day}"}}"#))
        }
        ("POST", "/sync") => {
            if length == 0 || length > MAX_BODY {
                return respond(&mut stream, "413 Payload Too Large", r#"{"error":"bad size"}"#);
            }
            let mut body = vec![0u8; length];
            reader.read_exact(&mut body)?;
            let body = String::from_utf8(body).unwrap_or_default();

            let (tx, rx) = mpsc::channel();
            let id = {
                let mut s = shared().lock().unwrap();
                s.next += 1;
                let id = s.next;
                s.pending.insert(id, tx);
                id
            };
            let _ = app.emit_to("main", "phone:sync", SyncEvent { id, body });
            let answer = rx.recv_timeout(Duration::from_secs(8));
            shared().lock().unwrap().pending.remove(&id);
            match answer {
                Ok(json) => respond(&mut stream, "200 OK", &json),
                Err(_) => respond(&mut stream, "503 Service Unavailable", r#"{"error":"desktop busy"}"#),
            }
        }
        _ => respond(&mut stream, "404 Not Found", r#"{"error":"not found"}"#),
    }
}

/// The main window's answer to a `phone:sync` event.
#[tauri::command]
pub fn phone_reply(id: u64, body: String) {
    if let Some(tx) = shared().lock().unwrap().pending.remove(&id) {
        let _ = tx.send(body);
    }
}

/// Set (or clear) the key a phone must send. Called on startup and after pairing.
/// The server starts the first time a key is set, so a PC that never pairs a
/// phone never opens a network port (and never sees the Windows firewall prompt).
#[tauri::command]
pub fn phone_set_key(app: AppHandle, key: Option<String>) {
    let key = key.filter(|k| k.len() >= 16);
    let start_now = {
        let mut s = shared().lock().unwrap();
        let first = key.is_some() && !s.started;
        if first {
            s.started = true;
        }
        s.key = key;
        first
    };
    if start_now {
        start(app);
    }
}

/// The web code reports when a focus session ends (0 when none is running),
/// and how many focus minutes were done today (the phone turns them into reels).
#[tauri::command]
pub fn phone_set_focus(until: u64, min: Option<u32>, day: Option<String>) {
    let mut g = shared().lock().unwrap();
    g.focus_until = until;
    if let (Some(m), Some(d)) = (min, day) {
        g.focus_min = m.min(24 * 60);
        g.focus_day = d;
    }
}

#[derive(Serialize)]
pub struct PhoneInfo {
    ip: String,
    port: u16,
    name: String,
}

/// The address the phone should use, for the pairing QR code.
#[tauri::command]
pub fn phone_info() -> PhoneInfo {
    // Connecting a UDP socket sends nothing; it only asks Windows which local
    // address it would use, which is this PC's address on the home network.
    let ip = UdpSocket::bind("0.0.0.0:0")
        .and_then(|s| {
            s.connect("192.168.0.1:9")?;
            s.local_addr()
        })
        .map(|a| a.ip().to_string())
        .unwrap_or_else(|_| "127.0.0.1".into());
    let name = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "My PC".into());
    PhoneInfo { ip, port: shared().lock().unwrap().port, name }
}

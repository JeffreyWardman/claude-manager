use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::LazyLock;

use serde::Deserialize;
use tauri::{AppHandle, Emitter};

const PORT: u16 = 23816;
static HOOK_URL: LazyLock<String> = LazyLock::new(|| format!("http://127.0.0.1:{PORT}/hook"));
const HOOK_TYPES: [&str; 4] = ["UserPromptSubmit", "PreToolUse", "Stop", "SubagentStop"];

#[cfg(target_os = "windows")]
fn hook_command() -> String {
    let url = &*HOOK_URL;
    format!(
        "powershell -NoProfile -Command \"try {{ $input | Invoke-WebRequest -Uri '{url}' -Method POST -ContentType 'application/json' -TimeoutSec 2 | Out-Null }} catch {{}}\""
    )
}

#[cfg(not(target_os = "windows"))]
fn hook_command() -> String {
    let url = &*HOOK_URL;
    format!("curl -sf --max-time 2 -X POST {url} -H 'Content-Type: application/json' -d @- || true")
}

/// Start the HTTP hook listener. Silently no-ops if the port is already bound.
pub(crate) fn start(app: AppHandle) {
    std::thread::spawn(move || {
        let listener = match TcpListener::bind(format!("127.0.0.1:{PORT}")) {
            Ok(l) => l,
            Err(_) => return,
        };
        for stream in listener.incoming().flatten() {
            let app = app.clone();
            std::thread::spawn(move || handle(stream, app));
        }
    });
}

/// Parse a raw HTTP request and return the event name that should be emitted, or
/// None if the request is malformed, the path is wrong, or the payload is invalid.
/// Pure function: extracted so it can be unit-tested without spinning up TCP.
pub(crate) fn parse_hook_request<R: BufRead>(reader: &mut R) -> Option<String> {
    const MAX_HEADERS: usize = 64;
    const MAX_HEADER_BYTES: usize = 16 * 1024;

    let mut request_line = String::new();
    match reader.read_line(&mut request_line) {
        Ok(0) | Err(_) => return None,
        Ok(_) => {}
    }
    let req = request_line.trim_end_matches(['\r', '\n']);
    if !(req.starts_with("POST /hook ") || req.starts_with("POST /hook?")) {
        return None;
    }

    let mut content_length: usize = 0;
    let mut header_count = 0usize;
    let mut header_bytes = request_line.len();
    loop {
        if header_count >= MAX_HEADERS || header_bytes >= MAX_HEADER_BYTES {
            return None;
        }
        let mut line = String::new();
        match reader.read_line(&mut line) {
            Ok(0) | Err(_) => return None,
            Ok(n) => {
                header_count += 1;
                header_bytes += n;
            }
        }
        if line == "\r\n" {
            break;
        }
        if line.to_ascii_lowercase().starts_with("content-length:") {
            if let Ok(n) = line["content-length:".len()..].trim().parse::<usize>() {
                content_length = n.min(64 * 1024);
            }
        }
    }

    let mut body = vec![0u8; content_length];
    if reader.read_exact(&mut body).is_err() {
        return None;
    }

    #[derive(Deserialize)]
    struct Payload {
        session_id: String,
        hook_event_name: String,
        tool_name: Option<String>,
    }

    let p: Payload = serde_json::from_slice(&body).ok()?;
    if !crate::utils::is_valid_session_id(&p.session_id) {
        return None;
    }
    let prefix = match p.hook_event_name.as_str() {
        "UserPromptSubmit" => "hook-computing-",
        "Stop" => "hook-stop-",
        // PreToolUse for the Agent tool fires just before a background agent is
        // launched, which is before the intermediate Stop. Use this to flag that
        // the next Stop should use the extended confirmation window.
        "PreToolUse" if matches!(p.tool_name.as_deref(), Some("Agent" | "Task")) => {
            "hook-agentlaunched-"
        }
        "SubagentStop" => "hook-agentdone-",
        _ => return None,
    };
    Some(format!("{prefix}{}", p.session_id))
}

fn handle(stream: std::net::TcpStream, app: AppHandle) {
    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(5)));
    if stream
        .peer_addr()
        .map(|a| !a.ip().is_loopback())
        .unwrap_or(true)
    {
        return;
    }

    let mut write_stream = match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    };

    let mut reader = BufReader::new(stream);
    let event = parse_hook_request(&mut reader);
    let _ = write_stream
        .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    if let Some(event) = event {
        let _ = app.emit(&event, ());
    }
}

/// Write UserPromptSubmit and Stop hooks into settings.json for every profile.
/// Merges with existing settings; skips entries already pointing at our URL.
pub(crate) fn install_hooks(config_dirs: &[PathBuf]) {
    let command = hook_command();
    for dir in config_dirs {
        let _ = install_for_dir(dir, &command);
    }
}

fn install_for_dir(dir: &std::path::Path, command: &str) -> Option<()> {
    let settings_path = dir.join("settings.json");

    let mut settings: serde_json::Value = if settings_path.exists() {
        let content = std::fs::read_to_string(&settings_path).ok()?;
        serde_json::from_str(&content).unwrap_or(serde_json::json!({}))
    } else {
        serde_json::json!({})
    };

    let obj = settings.as_object_mut()?;
    let hooks_val = obj.entry("hooks").or_insert_with(|| serde_json::json!({}));
    let hooks_map = hooks_val.as_object_mut()?;

    let mut changed = false;
    for hook_type in HOOK_TYPES {
        let entries = hooks_map
            .entry(hook_type)
            .or_insert_with(|| serde_json::json!([]));
        // Skip a corrupt single key instead of aborting the whole install.
        let Some(arr) = entries.as_array_mut() else {
            continue;
        };

        let already = arr.iter().any(|entry| {
            entry["hooks"]
                .as_array()
                .map(|hs| {
                    hs.iter().any(|h| {
                        h["command"]
                            .as_str()
                            .unwrap_or("")
                            .contains(HOOK_URL.as_str())
                    })
                })
                .unwrap_or(false)
        });

        if !already {
            arr.push(serde_json::json!({
                "matcher": "",
                "hooks": [{"type": "command", "command": command}]
            }));
            changed = true;
        }
    }

    if changed {
        if let Some(parent) = settings_path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let content = serde_json::to_string_pretty(&settings).ok()?;
        std::fs::write(&settings_path, content).ok()?;
    }

    Some(())
}

/// Strip any hook entries pointing at our HOOK_URL from a profile's settings.json.
/// Used when a profile is removed so its config isn't polluted with stale entries.
pub(crate) fn uninstall_hooks_for_dir(dir: &std::path::Path) -> Option<()> {
    let settings_path = dir.join("settings.json");
    if !settings_path.exists() {
        return Some(());
    }
    let content = std::fs::read_to_string(&settings_path).ok()?;
    let mut settings: serde_json::Value = serde_json::from_str(&content).ok()?;
    let obj = settings.as_object_mut()?;
    let hooks_val = obj.get_mut("hooks")?;
    let hooks_map = hooks_val.as_object_mut()?;

    let mut changed = false;
    for entries in hooks_map.values_mut() {
        let Some(arr) = entries.as_array_mut() else {
            continue;
        };
        let before = arr.len();
        arr.retain(|entry| {
            !entry["hooks"]
                .as_array()
                .map(|hs| {
                    hs.iter().any(|h| {
                        h["command"]
                            .as_str()
                            .unwrap_or("")
                            .contains(HOOK_URL.as_str())
                    })
                })
                .unwrap_or(false)
        });
        if arr.len() != before {
            changed = true;
        }
    }

    if changed {
        let content = serde_json::to_string_pretty(&settings).ok()?;
        std::fs::write(&settings_path, content).ok()?;
    }
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn read_settings(dir: &std::path::Path) -> serde_json::Value {
        let content = std::fs::read_to_string(dir.join("settings.json")).unwrap();
        serde_json::from_str(&content).unwrap()
    }

    #[test]
    fn hook_command_contains_url() {
        assert!(hook_command().contains(HOOK_URL.as_str()));
    }

    #[test]
    fn install_for_dir_creates_settings_with_all_four_hook_types() {
        let tmp = TempDir::new().unwrap();
        install_for_dir(tmp.path(), "test-command").unwrap();
        let val = read_settings(tmp.path());
        let hooks = val.get("hooks").unwrap().as_object().unwrap();
        for k in ["UserPromptSubmit", "PreToolUse", "Stop", "SubagentStop"] {
            assert!(hooks.contains_key(k), "missing hook type {k}");
            let arr = hooks[k].as_array().unwrap();
            assert_eq!(arr.len(), 1);
        }
    }

    #[test]
    fn install_for_dir_does_not_duplicate_existing_entries() {
        let tmp = TempDir::new().unwrap();
        let cmd = hook_command();
        install_for_dir(tmp.path(), &cmd).unwrap();
        install_for_dir(tmp.path(), &cmd).unwrap();
        let val = read_settings(tmp.path());
        let hooks = val["hooks"]["UserPromptSubmit"].as_array().unwrap();
        assert_eq!(hooks.len(), 1);
    }

    #[test]
    fn install_for_dir_merges_with_existing_unrelated_hooks() {
        let tmp = TempDir::new().unwrap();
        let existing = serde_json::json!({
            "hooks": {
                "UserPromptSubmit": [{
                    "matcher": "",
                    "hooks": [{"type": "command", "command": "other-cmd"}]
                }]
            }
        });
        std::fs::write(
            tmp.path().join("settings.json"),
            serde_json::to_string_pretty(&existing).unwrap(),
        )
        .unwrap();

        install_for_dir(tmp.path(), "test-cmd").unwrap();
        let val = read_settings(tmp.path());
        let arr = val["hooks"]["UserPromptSubmit"].as_array().unwrap();
        assert_eq!(arr.len(), 2);
    }

    #[test]
    fn install_for_dir_skips_corrupt_non_array_keys() {
        let tmp = TempDir::new().unwrap();
        // Pre-existing settings.json where one hook key is malformed
        let bad = serde_json::json!({
            "hooks": {
                "UserPromptSubmit": "not-an-array",
                "Stop": []
            }
        });
        std::fs::write(
            tmp.path().join("settings.json"),
            serde_json::to_string_pretty(&bad).unwrap(),
        )
        .unwrap();
        install_for_dir(tmp.path(), "test-cmd").unwrap();
        let val = read_settings(tmp.path());
        // Stop got the entry; UserPromptSubmit stayed as the corrupt string
        assert_eq!(val["hooks"]["Stop"].as_array().unwrap().len(), 1);
        assert_eq!(val["hooks"]["UserPromptSubmit"], "not-an-array");
    }

    #[test]
    fn uninstall_strips_our_hook_entries() {
        let tmp = TempDir::new().unwrap();
        let cmd = hook_command();
        install_for_dir(tmp.path(), &cmd).unwrap();
        uninstall_hooks_for_dir(tmp.path()).unwrap();
        let val = read_settings(tmp.path());
        for k in ["UserPromptSubmit", "Stop"] {
            let arr = val["hooks"][k].as_array().unwrap();
            assert!(arr.is_empty(), "hook entry not removed from {k}");
        }
    }

    #[test]
    fn uninstall_preserves_unrelated_hooks() {
        let tmp = TempDir::new().unwrap();
        let existing = serde_json::json!({
            "hooks": {
                "UserPromptSubmit": [
                    {"matcher": "", "hooks": [{"type": "command", "command": "other-cmd"}]},
                    {"matcher": "", "hooks": [{"type": "command", "command": &*HOOK_URL}]}
                ]
            }
        });
        std::fs::write(
            tmp.path().join("settings.json"),
            serde_json::to_string_pretty(&existing).unwrap(),
        )
        .unwrap();
        uninstall_hooks_for_dir(tmp.path()).unwrap();
        let val = read_settings(tmp.path());
        let arr = val["hooks"]["UserPromptSubmit"].as_array().unwrap();
        assert_eq!(arr.len(), 1);
        assert!(!arr[0].to_string().contains(HOOK_URL.as_str()));
    }

    #[test]
    fn uninstall_noop_if_no_settings_file() {
        let tmp = TempDir::new().unwrap();
        assert!(uninstall_hooks_for_dir(tmp.path()).is_some());
    }

    #[test]
    fn install_hooks_handles_multiple_dirs() {
        let tmp1 = TempDir::new().unwrap();
        let tmp2 = TempDir::new().unwrap();
        install_hooks(&[tmp1.path().to_path_buf(), tmp2.path().to_path_buf()]);
        assert!(tmp1.path().join("settings.json").exists());
        assert!(tmp2.path().join("settings.json").exists());
    }

    fn make_request(method_path: &str, body: &str) -> String {
        format!(
            "{} HTTP/1.1\r\nHost: localhost\r\nContent-Length: {}\r\n\r\n{}",
            method_path,
            body.len(),
            body,
        )
    }

    fn parse(req: &str) -> Option<String> {
        let mut cursor = std::io::Cursor::new(req.as_bytes());
        let mut reader = std::io::BufReader::new(&mut cursor);
        parse_hook_request(&mut reader)
    }

    #[test]
    fn parse_user_prompt_submit_returns_computing_event() {
        let body = r#"{"session_id":"12345678-1234-1234-1234-123456789012","hook_event_name":"UserPromptSubmit"}"#;
        let req = make_request("POST /hook", body);
        let event = parse(&req).unwrap();
        assert_eq!(event, "hook-computing-12345678-1234-1234-1234-123456789012");
    }

    #[test]
    fn parse_stop_returns_stop_event() {
        let body =
            r#"{"session_id":"12345678-1234-1234-1234-123456789012","hook_event_name":"Stop"}"#;
        let req = make_request("POST /hook", body);
        assert!(parse(&req).unwrap().starts_with("hook-stop-"));
    }

    #[test]
    fn parse_pretooluse_agent_returns_agentlaunched_event() {
        let body = r#"{"session_id":"12345678-1234-1234-1234-123456789012","hook_event_name":"PreToolUse","tool_name":"Agent"}"#;
        let req = make_request("POST /hook", body);
        assert!(parse(&req).unwrap().starts_with("hook-agentlaunched-"));
    }

    #[test]
    fn parse_pretooluse_non_agent_returns_none() {
        let body = r#"{"session_id":"12345678-1234-1234-1234-123456789012","hook_event_name":"PreToolUse","tool_name":"Read"}"#;
        let req = make_request("POST /hook", body);
        assert!(parse(&req).is_none());
    }

    #[test]
    fn parse_subagent_stop_returns_agentdone_event() {
        let body = r#"{"session_id":"12345678-1234-1234-1234-123456789012","hook_event_name":"SubagentStop"}"#;
        let req = make_request("POST /hook", body);
        assert!(parse(&req).unwrap().starts_with("hook-agentdone-"));
    }

    #[test]
    fn parse_unknown_event_returns_none() {
        let body = r#"{"session_id":"12345678-1234-1234-1234-123456789012","hook_event_name":"WeirdEvent"}"#;
        let req = make_request("POST /hook", body);
        assert!(parse(&req).is_none());
    }

    #[test]
    fn parse_rejects_get_request() {
        let req = make_request("GET /hook", "{}");
        assert!(parse(&req).is_none());
    }

    #[test]
    fn parse_rejects_wrong_path() {
        let req = make_request("POST /other", "{}");
        assert!(parse(&req).is_none());
    }

    #[test]
    fn parse_accepts_hook_with_query_string() {
        let body =
            r#"{"session_id":"12345678-1234-1234-1234-123456789012","hook_event_name":"Stop"}"#;
        let req = make_request("POST /hook?foo=bar", body);
        assert!(parse(&req).is_some());
    }

    #[test]
    fn parse_rejects_invalid_session_id() {
        let body = r#"{"session_id":"not-uuid","hook_event_name":"Stop"}"#;
        let req = make_request("POST /hook", body);
        assert!(parse(&req).is_none());
    }

    #[test]
    fn parse_rejects_invalid_json_body() {
        let req = make_request("POST /hook", "not json");
        assert!(parse(&req).is_none());
    }

    #[test]
    fn parse_handles_missing_content_length() {
        let req = "POST /hook HTTP/1.1\r\nHost: localhost\r\n\r\n";
        assert!(parse(req).is_none());
    }

    #[test]
    fn parse_caps_at_max_header_count() {
        let mut req = String::from("POST /hook HTTP/1.1\r\n");
        for i in 0..200 {
            req.push_str(&format!("X-Junk-{}: x\r\n", i));
        }
        req.push_str("\r\n");
        assert!(parse(&req).is_none());
    }

    #[test]
    fn parse_case_insensitive_content_length_header() {
        let body =
            r#"{"session_id":"12345678-1234-1234-1234-123456789012","hook_event_name":"Stop"}"#;
        let req = format!(
            "POST /hook HTTP/1.1\r\nCONTENT-LENGTH: {}\r\n\r\n{}",
            body.len(),
            body,
        );
        assert!(parse(&req).is_some());
    }

    #[test]
    fn parse_rejects_request_with_only_request_line() {
        let req = "POST /hook HTTP/1.1\r\n";
        assert!(parse(req).is_none());
    }

    #[test]
    fn parse_returns_none_on_empty_input() {
        assert!(parse("").is_none());
    }

    #[test]
    fn parse_caps_at_max_header_bytes() {
        let mut req = String::from("POST /hook HTTP/1.1\r\n");
        // Add one big header that's ~20KB > 16KB limit
        req.push_str("X-Huge: ");
        req.push_str(&"x".repeat(20 * 1024));
        req.push_str("\r\n\r\n");
        assert!(parse(&req).is_none());
    }

    #[test]
    fn parse_hook_request_via_buf_reader_round_trip() {
        // Confirm parse_hook_request works against the same BufReader<TcpStream>
        // wrapper used by handle(); use Vec<u8> via Cursor as the stream-like reader.
        use std::io::BufReader;
        let body =
            r#"{"session_id":"12345678-1234-1234-1234-123456789012","hook_event_name":"Stop"}"#;
        let req = make_request("POST /hook", body);
        let cursor = std::io::Cursor::new(req.into_bytes());
        let mut reader = BufReader::new(cursor);
        let event = parse_hook_request(&mut reader);
        assert!(event.unwrap().starts_with("hook-stop-"));
    }
}

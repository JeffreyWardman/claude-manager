use std::collections::HashSet;

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::sessions::{get_all_sessions, ClaudeSession};
use crate::utils::manager_config_dir;

/// Window numbers are stable: each new window claims the lowest unused integer
/// across currently-open windows. Number 1 is reserved for the original app
/// window (label "main"); subsequent windows are labelled "main-N-{timestamp}".
fn parse_window_number(label: &str) -> Option<usize> {
    if label == "main" {
        return Some(1);
    }
    let rest = label.strip_prefix("main-")?;
    let n_str = rest.split('-').next()?;
    n_str.parse::<usize>().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn window_number_main_is_one() {
        assert_eq!(parse_window_number("main"), Some(1));
    }

    #[test]
    fn window_number_parses_indexed_label() {
        assert_eq!(parse_window_number("main-2-1700000000000"), Some(2));
        assert_eq!(parse_window_number("main-42-1700000000000"), Some(42));
    }

    #[test]
    fn window_number_rejects_invalid_labels() {
        assert_eq!(parse_window_number("other"), None);
        assert_eq!(parse_window_number("main-x-y"), None);
        assert_eq!(parse_window_number("main--123"), None);
        assert_eq!(parse_window_number(""), None);
    }
}

fn lowest_unused_window_number(app: &AppHandle) -> usize {
    let used: HashSet<usize> = app
        .webview_windows()
        .keys()
        .filter_map(|label| parse_window_number(label.as_str()))
        .collect();
    let mut n = 1;
    while used.contains(&n) {
        n += 1;
    }
    n
}

#[tauri::command]
pub fn get_custom_themes() -> Vec<serde_json::Value> {
    let Some(dir) = manager_config_dir().map(|d| d.join("themes")) else {
        return vec![];
    };
    let Ok(entries) = std::fs::read_dir(&dir) else {
        return vec![];
    };
    entries
        .flatten()
        .filter(|e| e.path().extension().and_then(|x| x.to_str()) == Some("json"))
        .filter_map(|e| {
            let content = std::fs::read_to_string(e.path()).ok()?;
            serde_json::from_str::<serde_json::Value>(&content).ok()
        })
        .collect()
}

#[tauri::command]
pub fn get_sessions(
    config_dir: String,
    max_sessions: Option<usize>,
    keep_ids: Option<Vec<String>>,
) -> Vec<ClaudeSession> {
    let keep_ids: HashSet<String> = keep_ids.unwrap_or_default().into_iter().collect();
    get_all_sessions(&config_dir, max_sessions, &keep_ids)
}

#[tauri::command]
pub fn get_platform() -> &'static str {
    std::env::consts::OS
}

#[tauri::command]
pub fn play_sound(path: String) {
    std::thread::spawn(move || {
        // Canonicalize so paths starting with "-" can't be parsed as flags.
        // If the file doesn't exist, fail silently.
        let Ok(_safe_path) = std::fs::canonicalize(&path) else {
            return;
        };
        #[cfg(any(target_os = "macos", target_os = "linux"))]
        let safe_path = _safe_path;
        #[cfg(target_os = "macos")]
        {
            let _ = std::process::Command::new("afplay")
                .arg(&safe_path)
                .output();
        }
        #[cfg(target_os = "linux")]
        {
            let _ = std::process::Command::new("paplay")
                .arg(&safe_path)
                .output();
        }
        #[cfg(target_os = "windows")]
        {
            // Pass path via env var to avoid PowerShell metacharacter injection
            let _ = std::process::Command::new("powershell")
                .env("__CM_SOUND", &path)
                .args([
                    "-NoProfile",
                    "-c",
                    "(New-Object Media.SoundPlayer $env:__CM_SOUND).PlaySync()",
                ])
                .output();
        }
    });
}

#[tauri::command]
pub fn new_window(app: AppHandle, profile: Option<String>) -> Result<(), String> {
    let n = lowest_unused_window_number(&app);
    let label = format!(
        "main-{}-{}",
        n,
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
    );
    let mut url = String::from("/");
    if let Some(ref profile_id) = profile {
        let encoded: String = profile_id
            .bytes()
            .flat_map(|b| {
                if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.' {
                    vec![b as char]
                } else {
                    format!("%{:02X}", b).chars().collect()
                }
            })
            .collect();
        url = format!("/?profile={}", encoded);
    }
    let builder = WebviewWindowBuilder::new(&app, &label, WebviewUrl::App(url.into()))
        .title("ClaudeManager")
        .inner_size(1200.0, 800.0)
        .min_inner_size(800.0, 500.0)
        .visible(false)
        .background_color(tauri::window::Color(245, 239, 228, 255));
    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true);
    builder.build().map_err(|e: tauri::Error| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn set_badge_count(count: Option<i64>, app: AppHandle) {
    #[cfg(target_os = "macos")]
    {
        let _ = app.run_on_main_thread(move || unsafe {
            use objc2::MainThreadMarker;
            use objc2_app_kit::NSApplication;
            use objc2_foundation::NSString;

            let mtm = MainThreadMarker::new_unchecked();
            let ns_app = NSApplication::sharedApplication(mtm);
            let dock_tile = ns_app.dockTile();
            let label = match count {
                Some(n) if n > 0 => Some(NSString::from_str(&n.to_string())),
                _ => None,
            };
            dock_tile.setBadgeLabel(label.as_deref());
            dock_tile.display();
        });
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (count, app);
    }
}

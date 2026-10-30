//! Resolve the user's interactive login-shell `PATH`.
//!
//! Apps launched from Finder/Dock inherit launchd's minimal `PATH`
//! (`/usr/bin:/bin:/usr/sbin:/sbin`). Claude PTYs run via `$SHELL -l -c`, which
//! is a login shell but not interactive, so zsh skips `~/.zshrc` — where the
//! Claude installer (and most users) add `~/.local/bin`. Without this, `claude`
//! is "command not found" and every resumed/new session exits immediately.

use std::process::{Command, Stdio};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

const MARKER: &str = "__CM_PATH__";
const RESOLVE_TIMEOUT: Duration = Duration::from_secs(5);

static LOGIN_PATH: OnceLock<Option<String>> = OnceLock::new();

/// Start resolving in the background so the first PTY spawn doesn't pay for it.
pub fn warm_up() {
    std::thread::spawn(|| {
        login_path();
    });
}

/// The `PATH` an interactive login shell would see, or `None` if it couldn't be
/// resolved (callers should then leave `PATH` untouched). Cached after first call.
pub fn login_path() -> Option<&'static str> {
    LOGIN_PATH.get_or_init(resolve).as_deref()
}

fn resolve() -> Option<String> {
    let shell = std::env::var("SHELL").unwrap_or_else(|_| String::from("/bin/sh"));
    // Markers delimit PATH from anything rc files print (banners, motd, etc).
    let script = format!("printf '{MARKER}%s{MARKER}' \"$PATH\"");
    let mut child = Command::new(&shell)
        .args(["-i", "-l", "-c", &script])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;

    // An rc file that blocks (e.g. waits on a prompt) must not hang PTY spawns.
    let deadline = Instant::now() + RESOLVE_TIMEOUT;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() < deadline => {
                std::thread::sleep(Duration::from_millis(20));
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        }
    }
    let output = child.wait_with_output().ok()?;
    extract_marked(&String::from_utf8_lossy(&output.stdout))
}

/// Pull the value between the first pair of `MARKER`s, rejecting empty values.
fn extract_marked(output: &str) -> Option<String> {
    let start = output.find(MARKER)? + MARKER.len();
    let len = output[start..].find(MARKER)?;
    let value = output[start..start + len].trim();
    (!value.is_empty()).then(|| value.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_marked_returns_value_between_markers() {
        let out = format!("{MARKER}/a/bin:/usr/bin{MARKER}");
        assert_eq!(extract_marked(&out).as_deref(), Some("/a/bin:/usr/bin"));
    }

    #[test]
    fn extract_marked_ignores_surrounding_rc_noise() {
        let out = format!("Welcome!\n\x1b]0;title\x07{MARKER}/x:/y{MARKER}\nbye\n");
        assert_eq!(extract_marked(&out).as_deref(), Some("/x:/y"));
    }

    #[test]
    fn extract_marked_rejects_missing_or_empty() {
        assert_eq!(extract_marked("no markers here"), None);
        assert_eq!(extract_marked(&format!("{MARKER}/only/one")), None);
        assert_eq!(extract_marked(&format!("{MARKER}  {MARKER}")), None);
    }
}

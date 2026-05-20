use std::fs;
use std::path::{Path, PathBuf};

pub const NO_HOME_DIR: &str = "Cannot find home directory";

/// Returns `true` if a process with the given pid is currently running.
///
/// On Unix uses `kill(pid, 0)` via `libc` — checks process existence without
/// sending an actual signal. ~1µs per call vs ~1ms for a `kill -0` subprocess
/// fork; meaningful when polling 50+ sessions every few seconds.
///
/// On Windows still forks `tasklist /FI` (no comparable libc-style probe in
/// std), but this is also called less often there.
///
/// `pid == 0` always returns false — `kill(0, 0)` would signal the current
/// process group rather than probe pid 0.
#[must_use]
pub fn is_pid_alive(pid: u32) -> bool {
    if pid == 0 {
        return false;
    }
    #[cfg(unix)]
    {
        // SAFETY: `kill` with sig=0 only checks process existence; it doesn't
        // dereference any pointers or mutate state. `i32::try_from` rejects
        // pids that don't fit in pid_t.
        let Ok(pid_i32) = i32::try_from(pid) else {
            return false;
        };
        unsafe { libc::kill(pid_i32, 0) == 0 }
    }
    #[cfg(windows)]
    {
        std::process::Command::new("tasklist")
            .args(["/FI", &format!("PID eq {pid}"), "/NH", "/FO", "CSV"])
            .output()
            .map(|o| {
                let out = String::from_utf8_lossy(&o.stdout);
                out.lines().any(|line| {
                    line.split(',')
                        .nth(1)
                        .and_then(|s| s.trim_matches('"').parse::<u32>().ok())
                        == Some(pid)
                })
            })
            .unwrap_or(false)
    }
}

#[must_use]
pub fn manager_config_dir() -> Option<PathBuf> {
    dirs_next::home_dir().map(|h| h.join(".config").join("claude-manager"))
}

/// Validate a session ID is a UUID-like string (36 chars, alphanumeric + hyphens).
#[must_use]
pub fn is_valid_session_id(id: &str) -> bool {
    id.len() == 36 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

#[must_use]
pub fn project_name_from_cwd(cwd: &str) -> String {
    PathBuf::from(cwd)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(cwd)
        .to_string()
}

/// Modification time of `path` as unix milliseconds, or `0` on any IO error.
/// Computed from `as_secs() * 1000 + subsec_millis()` to avoid the silent
/// truncation that a `u128 -> i64 as` cast on `as_millis()` would risk for
/// pathological-future timestamps. Saturates near year 292271024.
#[must_use]
pub fn file_mtime_ms(path: &Path) -> i64 {
    fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| {
            i64::try_from(d.as_secs()).unwrap_or(i64::MAX / 1000) * 1000
                + i64::from(d.subsec_millis())
        })
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_short_session_id() {
        assert!(!is_valid_session_id(""));
        assert!(!is_valid_session_id("abc"));
        assert!(!is_valid_session_id(&"a".repeat(35)));
        assert!(!is_valid_session_id(&"a".repeat(37)));
    }

    #[test]
    fn accepts_uuid_form() {
        assert!(is_valid_session_id("12345678-1234-1234-1234-123456789012"));
        assert!(is_valid_session_id("abcdef01-2345-6789-abcd-ef0123456789"));
    }

    #[test]
    fn rejects_session_id_with_disallowed_chars() {
        let mut bad = "a".repeat(35);
        bad.push('/');
        assert!(!is_valid_session_id(&bad));
        let mut bad2 = "a".repeat(35);
        bad2.push('.');
        assert!(!is_valid_session_id(&bad2));
    }

    #[test]
    fn project_name_uses_last_segment() {
        assert_eq!(project_name_from_cwd("/home/foo/bar"), "bar");
        assert_eq!(project_name_from_cwd("/tmp"), "tmp");
        assert_eq!(project_name_from_cwd(""), "");
    }

    #[test]
    fn pid_zero_is_not_alive() {
        assert!(!is_pid_alive(0));
    }

    #[test]
    fn current_process_is_alive() {
        assert!(is_pid_alive(std::process::id()));
    }

    #[test]
    fn pid_unreasonably_high_is_not_alive() {
        assert!(!is_pid_alive(4_000_000));
    }

    #[test]
    fn file_mtime_ms_returns_zero_for_missing_file() {
        let p = std::path::Path::new("/this/file/does/not/exist/here");
        assert_eq!(file_mtime_ms(p), 0);
    }

    #[test]
    fn file_mtime_ms_returns_positive_for_existing_file() {
        let tmp = tempfile::NamedTempFile::new().unwrap();
        assert!(file_mtime_ms(tmp.path()) > 0);
    }

    #[test]
    fn manager_config_dir_returns_some() {
        assert!(manager_config_dir().is_some());
    }
}

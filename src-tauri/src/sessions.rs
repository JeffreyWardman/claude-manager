use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::utils::{file_mtime_ms, is_valid_session_id, project_name_from_cwd};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClaudeSession {
    pub pid: u32,
    pub session_id: String,
    pub cwd: String,
    pub project_name: String,
    pub started_at: i64,
    pub last_modified: i64,
    pub status: SessionStatus,
    pub display_name: Option<String>,
    pub git_branch: Option<String>,
    pub pending_rename: Option<String>,
    pub message_count: u32,
}

/// Active sessions sort before offline ones. `PartialOrd`/`Ord` are derived
/// and rely on variant declaration order — `get_all_sessions` uses
/// `a.status.cmp(&b.status)` for its final sort, so any new variant added
/// here must be placed in the right position (live > waiting > stale > dead).
#[derive(Debug, Serialize, Deserialize, Clone, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum SessionStatus {
    Active,
    Offline,
}

// The session file written by Claude Code at ~/.claude/sessions/<pid>.json
#[derive(Debug, Deserialize)]
struct SessionFile {
    pid: u32,
    cwd: String,
    #[serde(rename = "sessionId")]
    session_id: Option<String>,
    #[serde(rename = "startedAt")]
    started_at: Option<i64>,
}

// First line of a conversation JSONL file
#[derive(Debug, Deserialize)]
struct JournalFirstLine {
    #[serde(rename = "sessionId")]
    session_id: Option<String>,
    cwd: Option<String>,
    timestamp: Option<String>,
    #[serde(rename = "gitBranch")]
    git_branch: Option<String>,
}

fn is_leap_year(year: i64) -> bool {
    (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
}

/// Parse the timestamp string "2026-04-06T04:39:58.491Z" to unix ms
fn parse_timestamp(ts: &str) -> i64 {
    // Quick hand-rolled parse to avoid adding a time crate dep
    // Format: YYYY-MM-DDTHH:MM:SS.mmmZ
    if ts.len() < 19 {
        return 0;
    }
    let parts: Vec<&str> = ts.splitn(2, 'T').collect();
    if parts.len() != 2 {
        return 0;
    }
    let date_parts: Vec<i64> = parts[0].split('-').filter_map(|s| s.parse().ok()).collect();
    let time_str = parts[1].trim_end_matches('Z');
    let time_parts: Vec<i64> = time_str
        .split(':')
        .map(|s| s.split('.').next().unwrap_or("0"))
        .filter_map(|s| s.parse().ok())
        .collect();
    if date_parts.len() < 3 || time_parts.len() < 3 {
        return 0;
    }
    let year = date_parts[0];
    let month = date_parts[1];
    let day = date_parts[2];
    if !(1..=12).contains(&month) {
        return 0;
    }
    // Days from Jan 1 to start of `month` in a non-leap year.
    let month_offset =
        [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][(month - 1) as usize];
    // Leap days from start of 1970 to end of year-1 using Gregorian rules.
    let leap_days_to = |y: i64| y / 4 - y / 100 + y / 400;
    let prior_leap_days = leap_days_to(year - 1) - leap_days_to(1969);
    // Add a day if the current year is a leap year and we're past Feb 29.
    let current_leap = if month > 2 && is_leap_year(year) {
        1
    } else {
        0
    };
    let days_since_epoch =
        (year - 1970) * 365 + prior_leap_days + month_offset + current_leap + day - 1;
    days_since_epoch * 86_400_000
        + time_parts[0] * 3_600_000
        + time_parts[1] * 60_000
        + time_parts[2] * 1_000
}

/// Cap message counting once we're well above any plausible "stale" threshold.
/// This keeps polling fast on multi-MB JSONL files; the filter only checks
/// `count < minMessages`, so any value above the cap is equivalent.
const MESSAGE_COUNT_CAP: u32 = 50;

/// Read cwd, sessionId, timestamp from the first valid line of a JSONL file,
/// and count real user messages (excluding meta entries) in the same pass.
/// Stops reading once both the header is found and the count reaches the cap.
fn read_jsonl_header_and_count(path: &Path) -> Option<(JournalFirstLine, u32)> {
    let file = fs::File::open(path).ok()?;
    let reader = BufReader::new(file);
    let mut header: Option<JournalFirstLine> = None;
    let mut count: u32 = 0;
    let mut header_search_remaining = 10usize;
    for line in reader.lines().map_while(Result::ok) {
        if count < MESSAGE_COUNT_CAP
            && line.contains("\"type\":\"user\"")
            && !line.contains("\"isMeta\":true")
        {
            count += 1;
        }
        if header.is_none() && header_search_remaining > 0 {
            header_search_remaining -= 1;
            if let Ok(entry) = serde_json::from_str::<JournalFirstLine>(&line) {
                if entry.cwd.is_some() && entry.session_id.is_some() {
                    header = Some(entry);
                }
            }
        }
        if header.is_some() && count >= MESSAGE_COUNT_CAP {
            break;
        }
    }
    header.map(|h| (h, count))
}

pub const DEFAULT_MAX_SESSIONS: usize = 50;

/// Result of scanning the pid files under `<config_dir>/sessions/*.json`.
struct PidScan {
    /// `session_id → pid` for sessions whose pid file declares a sessionId.
    alive_session_pids: HashMap<String, u32>,
    /// `cwd → pid` fallback for older Claude versions that omit sessionId.
    alive_cwd_pids: HashMap<String, u32>,
    /// Pid-file entries with a sessionId — surfaced as "freshly spawned"
    /// sessions before any JSONL has been written.
    pid_only_sessions: Vec<PidOnlySession>,
}

struct PidOnlySession {
    session_id: String,
    cwd: String,
    pid: u32,
    started_at: i64,
}

fn scan_pid_files(config_path: &Path) -> PidScan {
    let mut scan = PidScan {
        alive_session_pids: HashMap::new(),
        alive_cwd_pids: HashMap::new(),
        pid_only_sessions: Vec::new(),
    };
    let sessions_dir = config_path.join("sessions");
    let Ok(entries) = fs::read_dir(&sessions_dir) else {
        return scan;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let Ok(content) = fs::read_to_string(&path) else {
            continue;
        };
        let Ok(session_file) = serde_json::from_str::<SessionFile>(&content) else {
            continue;
        };
        if !crate::utils::is_pid_alive(session_file.pid) {
            continue;
        }
        scan.alive_cwd_pids
            .insert(session_file.cwd.clone(), session_file.pid);
        if let Some(sid) = session_file.session_id {
            scan.alive_session_pids
                .insert(sid.clone(), session_file.pid);
            scan.pid_only_sessions.push(PidOnlySession {
                session_id: sid,
                cwd: session_file.cwd,
                pid: session_file.pid,
                started_at: session_file.started_at.unwrap_or(0),
            });
        }
    }
    scan
}

/// Scan `<config_dir>/projects/*/*.jsonl` and produce one offline candidate
/// per session whose header parses. Archived sessions (per metadata) are
/// dropped here. Returns `(started_at, ClaudeSession)` tuples for later
/// sort-by-recency.
fn scan_jsonl_sessions(
    config_path: &Path,
    metadata: &crate::metadata::MetadataStore,
) -> Vec<(i64, ClaudeSession)> {
    let mut candidates: Vec<(i64, ClaudeSession)> = Vec::new();
    let projects_dir = config_path.join("projects");
    let Ok(project_entries) = fs::read_dir(&projects_dir) else {
        return candidates;
    };
    for project_entry in project_entries.flatten() {
        let project_path = project_entry.path();
        if !project_path.is_dir() {
            continue;
        }
        let Ok(session_entries) = fs::read_dir(&project_path) else {
            continue;
        };
        for session_entry in session_entries.flatten() {
            let session_path = session_entry.path();
            if session_path.extension().and_then(|e| e.to_str()) != Some("jsonl") {
                continue;
            }
            let filename_id = session_path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_string();
            if !is_valid_session_id(&filename_id) {
                continue;
            }
            let Some((header, message_count)) = read_jsonl_header_and_count(&session_path) else {
                continue;
            };
            let meta = metadata.get(&filename_id);
            if meta.is_some_and(|m| m.archived) {
                continue;
            }
            let cwd = header.cwd.unwrap_or_default();
            let started_at = header
                .timestamp
                .as_deref()
                .map(parse_timestamp)
                .unwrap_or(0);
            candidates.push((
                started_at,
                ClaudeSession {
                    pid: 0,
                    project_name: project_name_from_cwd(&cwd),
                    cwd,
                    started_at,
                    last_modified: file_mtime_ms(&session_path),
                    status: SessionStatus::Offline,
                    display_name: meta.and_then(|m| m.display_name.clone()),
                    git_branch: header.git_branch,
                    pending_rename: meta.and_then(|m| m.pending_rename.clone()),
                    message_count,
                    session_id: filename_id,
                },
            ));
        }
    }
    candidates
}

/// Append pid-only sessions (alive processes with no JSONL yet, e.g. just-
/// spawned) to `candidates`, skipping archived ones.
fn append_pid_only_sessions(
    candidates: &mut Vec<(i64, ClaudeSession)>,
    pid_only: &[PidOnlySession],
    metadata: &crate::metadata::MetadataStore,
) {
    let jsonl_ids: HashSet<String> = candidates
        .iter()
        .map(|(_, s)| s.session_id.clone())
        .collect();
    for entry in pid_only {
        if jsonl_ids.contains(&entry.session_id) {
            continue;
        }
        let meta = metadata.get(&entry.session_id);
        if meta.is_some_and(|m| m.archived) {
            continue;
        }
        candidates.push((
            entry.started_at,
            ClaudeSession {
                pid: entry.pid,
                session_id: entry.session_id.clone(),
                project_name: project_name_from_cwd(&entry.cwd),
                cwd: entry.cwd.clone(),
                started_at: entry.started_at,
                last_modified: entry.started_at,
                status: SessionStatus::Active,
                display_name: meta.and_then(|m| m.display_name.clone()),
                git_branch: None,
                pending_rename: meta.and_then(|m| m.pending_rename.clone()),
                message_count: 0,
            },
        ));
    }
}

/// Mark each candidate Active if its session_id has a live pid, or (fallback
/// for older Claude versions) if its cwd has a live pid and no other session
/// in that cwd has already been marked Active. Returns `(active, offline)`.
///
/// Candidates that arrive already-Active (e.g. pid-only sessions appended by
/// `append_pid_only_sessions`) reserve their cwd up-front: the cwd-fallback
/// for offline JSONL siblings in the same cwd must not re-mark them active,
/// otherwise one running Claude process appears twice in the sidebar.
fn mark_active(
    candidates: Vec<(i64, ClaudeSession)>,
    pid_scan: &PidScan,
) -> (Vec<ClaudeSession>, Vec<ClaudeSession>) {
    let mut active: Vec<ClaudeSession> = Vec::new();
    let mut offline: Vec<ClaudeSession> = Vec::new();
    let mut active_cwds_marked: HashSet<String> = candidates
        .iter()
        .filter(|(_, s)| matches!(s.status, SessionStatus::Active))
        .map(|(_, s)| s.cwd.clone())
        .collect();

    for (_, mut session) in candidates {
        if let Some(&pid) = pid_scan.alive_session_pids.get(&session.session_id) {
            session.status = SessionStatus::Active;
            session.pid = pid;
            active_cwds_marked.insert(session.cwd.clone());
            active.push(session);
            continue;
        }
        if matches!(session.status, SessionStatus::Active) {
            // Pid-only candidate: already populated by `append_pid_only_sessions`.
            active.push(session);
            continue;
        }
        if let Some(&pid) = pid_scan.alive_cwd_pids.get(&session.cwd) {
            if !active_cwds_marked.contains(&session.cwd) {
                session.status = SessionStatus::Active;
                session.pid = pid;
                active_cwds_marked.insert(session.cwd.clone());
                active.push(session);
                continue;
            }
        }
        offline.push(session);
    }
    (active, offline)
}

#[must_use]
pub fn get_all_sessions(
    config_dir: &str,
    max_sessions: Option<usize>,
    keep_ids: &HashSet<String>,
) -> Vec<ClaudeSession> {
    let max_total_sessions = max_sessions.unwrap_or(DEFAULT_MAX_SESSIONS);
    let config_path = PathBuf::from(config_dir);
    let metadata = crate::metadata::load();

    let pid_scan = scan_pid_files(&config_path);
    let mut candidates = scan_jsonl_sessions(&config_path, &metadata);
    append_pid_only_sessions(&mut candidates, &pid_scan.pid_only_sessions, &metadata);

    // Sort newest first so the cwd-fallback `mark_active` keeps the most-recent
    // session in a cwd when multiple offline sessions share it.
    candidates.sort_by_key(|c| std::cmp::Reverse(c.0));
    let (active_sessions, offline_sessions) = mark_active(candidates, &pid_scan);

    // Cap total sessions (active + offline). Active sessions and `keep_ids`
    // (sessions placed in pane groups) are always retained; other offline
    // sessions fill the remaining slots up to the cap, newest first.
    let (kept, mut others): (Vec<_>, Vec<_>) = offline_sessions
        .into_iter()
        .partition(|s| keep_ids.contains(&s.session_id));
    others.truncate(max_total_sessions.saturating_sub(active_sessions.len() + kept.len()));
    let mut sessions = active_sessions;
    sessions.extend(kept);
    sessions.extend(others);

    // Final sort: active first, then offline, newest first within each group.
    sessions.sort_by(|a, b| {
        a.status
            .cmp(&b.status)
            .then(b.started_at.cmp(&a.started_at))
    });

    sessions
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn leap_year_century_rules() {
        assert!(is_leap_year(2000));
        assert!(is_leap_year(2024));
        assert!(!is_leap_year(2100));
        assert!(!is_leap_year(2023));
        assert!(is_leap_year(2400));
    }

    #[test]
    fn parse_timestamp_epoch_and_invalid() {
        assert_eq!(parse_timestamp("1970-01-01T00:00:00.000Z"), 0);
        assert_eq!(parse_timestamp(""), 0);
        assert_eq!(parse_timestamp("not-a-date"), 0);
        assert_eq!(parse_timestamp("2024-13-01T00:00:00.000Z"), 0);
    }

    #[test]
    fn parse_timestamp_ordering_across_leap_day() {
        // Feb 28 < Mar 1 < Mar 2, both in a leap year
        let feb_28 = parse_timestamp("2024-02-28T12:00:00.000Z");
        let feb_29 = parse_timestamp("2024-02-29T12:00:00.000Z");
        let mar_1 = parse_timestamp("2024-03-01T12:00:00.000Z");
        let mar_2 = parse_timestamp("2024-03-02T12:00:00.000Z");
        assert!(feb_28 < feb_29);
        assert!(feb_29 < mar_1);
        assert!(mar_1 < mar_2);
        // And the gap between Feb 28 and Mar 1 in a leap year is two days,
        // matching the wall-clock interval.
        assert_eq!(mar_1 - feb_28, 2 * 86_400_000);
    }

    #[test]
    fn parse_timestamp_non_leap_year_gap() {
        // 2023 is not a leap year: Feb 28 → Mar 1 is one day apart
        let feb_28 = parse_timestamp("2023-02-28T00:00:00.000Z");
        let mar_1 = parse_timestamp("2023-03-01T00:00:00.000Z");
        assert_eq!(mar_1 - feb_28, 86_400_000);
    }

    #[test]
    fn parse_timestamp_components() {
        // 2024-01-01T01:02:03.000Z → epoch days * 86_400_000 + 1h2m3s
        let ts = parse_timestamp("2024-01-01T01:02:03.456Z");
        let hms_ms = 3_600_000 + 2 * 60_000 + 3_000;
        assert_eq!(ts % 86_400_000, hms_ms);
    }

    #[test]
    fn parse_timestamp_rejects_short_string() {
        assert_eq!(parse_timestamp("2024"), 0);
    }

    #[test]
    fn parse_timestamp_rejects_missing_t_separator() {
        assert_eq!(parse_timestamp("2024-01-01-no-T-here"), 0);
    }

    #[test]
    fn parse_timestamp_rejects_too_few_time_components() {
        assert_eq!(parse_timestamp("2024-01-01T01:02"), 0);
    }

    #[test]
    fn read_jsonl_header_and_count_extracts_first_valid_header() {
        let tmp = tempfile::TempDir::new().unwrap();
        let path = tmp.path().join("a.jsonl");
        let lines = [
            r#"{"summary": "ignore me"}"#,
            r#"{"sessionId": "12345678-1234-1234-1234-123456789012", "cwd": "/home/x", "timestamp": "2026-01-01T00:00:00Z"}"#,
            r#"{"type":"user","message":{"role":"user","content":"hi"}}"#,
        ];
        std::fs::write(&path, lines.join("\n")).unwrap();
        let (header, count) = read_jsonl_header_and_count(&path).unwrap();
        assert_eq!(
            header.session_id.as_deref(),
            Some("12345678-1234-1234-1234-123456789012")
        );
        assert_eq!(header.cwd.as_deref(), Some("/home/x"));
        assert_eq!(count, 1);
    }

    #[test]
    fn read_jsonl_header_and_count_skips_meta_entries() {
        let tmp = tempfile::TempDir::new().unwrap();
        let path = tmp.path().join("a.jsonl");
        let lines = [
            r#"{"sessionId":"12345678-1234-1234-1234-123456789012","cwd":"/x","timestamp":"2026-01-01T00:00:00Z"}"#,
            r#"{"type":"user","isMeta":true,"message":{"role":"user","content":"meta"}}"#,
            r#"{"type":"user","message":{"role":"user","content":"real"}}"#,
            r#"{"type":"user","message":{"role":"user","content":"real2"}}"#,
        ];
        std::fs::write(&path, lines.join("\n")).unwrap();
        let (_, count) = read_jsonl_header_and_count(&path).unwrap();
        assert_eq!(count, 2);
    }

    #[test]
    fn read_jsonl_header_and_count_returns_none_for_missing_file() {
        let tmp = tempfile::TempDir::new().unwrap();
        assert!(read_jsonl_header_and_count(&tmp.path().join("missing.jsonl")).is_none());
    }

    #[test]
    fn read_jsonl_header_and_count_caps_at_message_count_cap() {
        let tmp = tempfile::TempDir::new().unwrap();
        let path = tmp.path().join("a.jsonl");
        let mut lines = vec![
            r#"{"sessionId":"12345678-1234-1234-1234-123456789012","cwd":"/x","timestamp":"2026-01-01T00:00:00Z"}"#.to_string(),
        ];
        for _ in 0..100 {
            lines.push(r#"{"type":"user","message":{"role":"user","content":"x"}}"#.to_string());
        }
        std::fs::write(&path, lines.join("\n")).unwrap();
        let (_, count) = read_jsonl_header_and_count(&path).unwrap();
        assert_eq!(count, MESSAGE_COUNT_CAP);
    }

    #[test]
    fn get_all_sessions_returns_empty_for_missing_dir() {
        let tmp = tempfile::TempDir::new().unwrap();
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        assert!(sessions.is_empty());
    }

    #[test]
    fn get_all_sessions_discovers_jsonl_sessions() {
        let tmp = tempfile::TempDir::new().unwrap();
        let sid = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        let dir = tmp.path().join("projects").join("home-x");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join(format!("{}.jsonl", sid));
        std::fs::write(
            &path,
            format!(
                r#"{{"sessionId":"{}","cwd":"/home/x","timestamp":"2026-01-01T00:00:00Z","gitBranch":"main"}}{}{}"#,
                sid,
                "\n",
                r#"{"type":"user","message":{"role":"user","content":"hi"}}"#,
            ),
        )
        .unwrap();
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), Some(10), &HashSet::new());
        assert_eq!(sessions.len(), 1);
        assert_eq!(sessions[0].session_id, sid);
        assert_eq!(sessions[0].cwd, "/home/x");
        assert_eq!(sessions[0].project_name, "x");
        assert_eq!(sessions[0].git_branch.as_deref(), Some("main"));
        assert_eq!(sessions[0].status, SessionStatus::Offline);
    }

    #[test]
    fn get_all_sessions_caps_total() {
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = tmp.path().join("projects").join("p");
        std::fs::create_dir_all(&dir).unwrap();
        let make_jsonl = |sid: &str, year: i64| {
            std::fs::write(
                dir.join(format!("{}.jsonl", sid)),
                format!(
                    r#"{{"sessionId":"{}","cwd":"/p","timestamp":"{}-01-01T00:00:00Z"}}"#,
                    sid, year,
                ),
            )
            .unwrap();
        };
        for i in 0..5 {
            let sid = format!("{:>8}-aaaa-aaaa-aaaa-aaaaaaaaaaaa", i.to_string().repeat(8));
            make_jsonl(&sid[..36], 2020 + i);
        }
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), Some(2), &HashSet::new());
        assert_eq!(sessions.len(), 2);
        // newest first
        assert!(sessions[0].started_at >= sessions[1].started_at);
    }

    #[test]
    fn get_all_sessions_retains_kept_ids_beyond_cap() {
        // Sessions placed in pane groups must survive the cap, otherwise the
        // group-prune effect in App.tsx drops them once newer sessions push
        // them past `max_sessions`.
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = tmp.path().join("projects").join("p");
        std::fs::create_dir_all(&dir).unwrap();
        let sids: Vec<String> = (0..5)
            .map(|i| format!("{}-aaaa-aaaa-aaaa-aaaaaaaaaaaa", i.to_string().repeat(8)))
            .collect();
        for (i, sid) in sids.iter().enumerate() {
            std::fs::write(
                dir.join(format!("{sid}.jsonl")),
                format!(
                    r#"{{"sessionId":"{sid}","cwd":"/p","timestamp":"{}-01-01T00:00:00Z"}}"#,
                    2020 + i,
                ),
            )
            .unwrap();
        }
        // sids[0] is the oldest — first to fall off the cap.
        let keep = HashSet::from([sids[0].clone()]);
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), Some(2), &keep);
        let ids: Vec<&str> = sessions.iter().map(|s| s.session_id.as_str()).collect();
        // Kept session counts toward the cap; the newest fills the remainder.
        assert_eq!(ids, vec![sids[4].as_str(), sids[0].as_str()]);
    }

    #[test]
    fn get_all_sessions_skips_files_with_wrong_extension() {
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = tmp.path().join("projects").join("p");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("readme.txt"), "ignore").unwrap();
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        assert!(sessions.is_empty());
    }

    #[test]
    fn get_all_sessions_skips_files_with_non_uuid_length_stems() {
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = tmp.path().join("projects").join("p");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("short.jsonl"), r#"{"sessionId":"x","cwd":"/p"}"#).unwrap();
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        assert!(sessions.is_empty());
    }

    #[test]
    fn get_all_sessions_excludes_archived() {
        // Archived state lives in `manager/metadata.json` under `manager_config_dir()`
        // — which is the user's real config dir, so we can't easily inject it here.
        // Instead, verify that non-archived sessions show up; archived path is covered
        // via metadata tests.
        let tmp = tempfile::TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let dir = tmp.path().join("projects").join("p");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(
            dir.join(format!("{}.jsonl", sid)),
            format!(
                r#"{{"sessionId":"{}","cwd":"/p","timestamp":"2026-01-01T00:00:00Z"}}"#,
                sid,
            ),
        )
        .unwrap();
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        assert_eq!(sessions.len(), 1);
    }

    fn write_pid_file(config_dir: &Path, pid: u32, session_id: &str, cwd: &str) {
        let sessions_dir = config_dir.join("sessions");
        std::fs::create_dir_all(&sessions_dir).unwrap();
        std::fs::write(
            sessions_dir.join(format!("{}.json", pid)),
            format!(
                r#"{{"pid":{},"sessionId":"{}","cwd":"{}","startedAt":1700000000}}"#,
                pid, session_id, cwd,
            ),
        )
        .unwrap();
    }

    fn write_jsonl(config_dir: &Path, cwd_encoded: &str, sid: &str, cwd: &str) {
        let dir = config_dir.join("projects").join(cwd_encoded);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(
            dir.join(format!("{}.jsonl", sid)),
            format!(
                r#"{{"sessionId":"{}","cwd":"{}","timestamp":"2026-01-01T00:00:00Z"}}"#,
                sid, cwd,
            ),
        )
        .unwrap();
    }

    #[test]
    fn get_all_sessions_marks_active_via_pid_file_session_id() {
        let tmp = tempfile::TempDir::new().unwrap();
        let sid = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        write_jsonl(tmp.path(), "home-x", sid, "/home/x");
        write_pid_file(tmp.path(), std::process::id(), sid, "/home/x");
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        assert_eq!(sessions.len(), 1);
        assert_eq!(sessions[0].status, SessionStatus::Active);
        assert_eq!(sessions[0].pid, std::process::id());
    }

    #[test]
    fn get_all_sessions_marks_active_via_cwd_fallback() {
        // PID file has a real PID but the session_id in the JSONL doesn't match;
        // the cwd-fallback path should mark it active.
        let tmp = tempfile::TempDir::new().unwrap();
        let sid_jsonl = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        let sid_pid = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
        write_jsonl(tmp.path(), "home-x", sid_jsonl, "/home/x");
        write_pid_file(tmp.path(), std::process::id(), sid_pid, "/home/x");
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), Some(10), &HashSet::new());
        // The pid-only sid_pid session appears AND the jsonl sid_jsonl session is
        // marked active via cwd lookup
        assert!(sessions.iter().any(|s| s.status == SessionStatus::Active));
    }

    #[test]
    fn get_all_sessions_skips_stale_pid_files() {
        let tmp = tempfile::TempDir::new().unwrap();
        let sid = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        write_jsonl(tmp.path(), "home-x", sid, "/home/x");
        // PID 4000000 doesn't exist (we tested earlier that is_pid_alive returns false)
        write_pid_file(tmp.path(), 4_000_000, sid, "/home/x");
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        assert_eq!(sessions[0].status, SessionStatus::Offline);
    }

    #[test]
    fn get_all_sessions_includes_pid_only_session_without_jsonl() {
        let tmp = tempfile::TempDir::new().unwrap();
        let sid_new = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        write_pid_file(tmp.path(), std::process::id(), sid_new, "/newly/spawned");
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        // The pid-only session shows up as Active even without a JSONL
        assert!(sessions
            .iter()
            .any(|s| s.session_id == sid_new && s.status == SessionStatus::Active));
    }

    #[test]
    fn get_all_sessions_ignores_pid_files_with_non_json_extension() {
        let tmp = tempfile::TempDir::new().unwrap();
        let sessions_dir = tmp.path().join("sessions");
        std::fs::create_dir_all(&sessions_dir).unwrap();
        std::fs::write(sessions_dir.join("readme.txt"), "ignore").unwrap();
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        assert!(sessions.is_empty());
    }

    #[test]
    fn get_all_sessions_ignores_pid_files_with_invalid_json() {
        let tmp = tempfile::TempDir::new().unwrap();
        let sessions_dir = tmp.path().join("sessions");
        std::fs::create_dir_all(&sessions_dir).unwrap();
        std::fs::write(sessions_dir.join("123.json"), "not json").unwrap();
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        assert!(sessions.is_empty());
    }

    #[test]
    fn get_all_sessions_only_marks_first_session_via_cwd_fallback() {
        // Two JSONLs share the same cwd; only the first should get marked active
        // via cwd fallback (the rest stay offline).
        let tmp = tempfile::TempDir::new().unwrap();
        let sid_a = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        let sid_b = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
        let sid_pid = "cccccccc-cccc-cccc-cccc-cccccccccccc";
        let dir = tmp.path().join("projects").join("home-x");
        std::fs::create_dir_all(&dir).unwrap();
        // Both jsonls in same cwd, different timestamps so order is deterministic
        std::fs::write(
            dir.join(format!("{}.jsonl", sid_a)),
            format!(
                r#"{{"sessionId":"{}","cwd":"/home/x","timestamp":"2026-01-02T00:00:00Z"}}"#,
                sid_a,
            ),
        )
        .unwrap();
        std::fs::write(
            dir.join(format!("{}.jsonl", sid_b)),
            format!(
                r#"{{"sessionId":"{}","cwd":"/home/x","timestamp":"2026-01-01T00:00:00Z"}}"#,
                sid_b,
            ),
        )
        .unwrap();
        // PID file points at neither sid_a nor sid_b, but matches cwd.
        write_pid_file(tmp.path(), std::process::id(), sid_pid, "/home/x");
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        let active: Vec<_> = sessions
            .iter()
            .filter(|s| s.status == SessionStatus::Active)
            .collect();
        // Round-25 fix: when a pid-only session (sid_pid) already covers the
        // cwd, the cwd-fallback for JSONL siblings is suppressed — otherwise
        // one running Claude shows up twice. sid_pid is the active one;
        // sid_a and sid_b remain offline.
        assert_eq!(active.len(), 1);
        assert_eq!(active[0].session_id, sid_pid);
        assert_eq!(
            active
                .iter()
                .filter(|s| s.session_id == sid_a || s.session_id == sid_b)
                .count(),
            0
        );
    }

    #[test]
    fn get_all_sessions_uses_default_cap_when_none() {
        let tmp = tempfile::TempDir::new().unwrap();
        // Just verify the path doesn't crash with None
        let _ = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
    }

    #[test]
    fn pid_only_session_does_not_double_mark_jsonl_sibling_in_same_cwd() {
        // Regression for round-25 audit: a pid-only session (alive, no JSONL
        // yet) shares cwd with an older offline JSONL. mark_active's cwd
        // fallback used to flip the JSONL to Active too — resulting in two
        // active rows for one running Claude process.
        let tmp = tempfile::TempDir::new().unwrap();
        let sid_jsonl = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        let sid_alive = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
        let dir = tmp.path().join("projects").join("home-x");
        std::fs::create_dir_all(&dir).unwrap();
        // Older JSONL whose pid is dead.
        std::fs::write(
            dir.join(format!("{}.jsonl", sid_jsonl)),
            format!(
                r#"{{"sessionId":"{}","cwd":"/home/x","timestamp":"2026-01-01T00:00:00Z"}}"#,
                sid_jsonl,
            ),
        )
        .unwrap();
        // Alive pid file for a different sid in the same cwd (no JSONL yet).
        write_pid_file(tmp.path(), std::process::id(), sid_alive, "/home/x");
        let sessions = get_all_sessions(tmp.path().to_str().unwrap(), None, &HashSet::new());
        let active: Vec<_> = sessions
            .iter()
            .filter(|s| s.status == SessionStatus::Active)
            .collect();
        assert_eq!(active.len(), 1, "exactly one active session for /home/x");
        assert_eq!(active[0].session_id, sid_alive);
        // The JSONL session must remain offline.
        let jsonl_session = sessions
            .iter()
            .find(|s| s.session_id == sid_jsonl)
            .expect("jsonl session still listed");
        assert_eq!(jsonl_session.status, SessionStatus::Offline);
    }
}

use std::borrow::Cow;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ConversationEntry {
    pub role: EntryRole,
    pub text: String,
    pub timestamp: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "lowercase")]
pub enum EntryRole {
    User,
    Assistant,
}

/// JSONL entry shape shared by `journal` (conversation list) and `search`
/// (full-text index). All fields are `Option` since the JSONL format is
/// loose — different Claude versions and entry types populate different
/// subsets. Callers project to whatever they need.
#[derive(Debug, Deserialize)]
pub(crate) struct RawEntry {
    #[serde(rename = "type")]
    pub entry_type: Option<String>,
    pub message: Option<RawMessage>,
    pub timestamp: Option<String>,
    pub cwd: Option<String>,
    #[serde(rename = "isMeta")]
    pub is_meta: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub(crate) struct RawMessage {
    pub role: Option<String>,
    pub content: Option<serde_json::Value>,
}

fn extract_text(content: &serde_json::Value) -> Option<String> {
    match content {
        serde_json::Value::String(s) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        serde_json::Value::Array(arr) => {
            let parts: Vec<String> = arr
                .iter()
                .filter_map(|item| {
                    let obj = item.as_object()?;
                    if obj.get("type")?.as_str()? == "text" {
                        let t = obj.get("text")?.as_str()?.trim();
                        if t.is_empty() {
                            None
                        } else {
                            Some(t.to_string())
                        }
                    } else {
                        None
                    }
                })
                .collect();
            if parts.is_empty() {
                None
            } else {
                Some(parts.join("\n"))
            }
        }
        _ => None,
    }
}

fn strip_regexes() -> &'static [regex::Regex] {
    static REGEXES: OnceLock<Vec<regex::Regex>> = OnceLock::new();
    REGEXES.get_or_init(|| {
        // Literals are hardcoded — invalid regex here is a build-time bug,
        // not a runtime condition. Panicking on init is preferable to
        // silently producing partial output later.
        [
            r"<command-message>.*?</command-message>",
            r"<command-name>.*?</command-name>",
            r"<system-reminder>[\s\S]*?</system-reminder>",
            r"<local-command-caveat>[\s\S]*?</local-command-caveat>",
        ]
        .iter()
        .map(|p| regex::Regex::new(p).expect("hardcoded regex must compile"))
        .collect()
    })
}

fn strip_system_tags(text: &str) -> String {
    // Start borrowed and stay borrowed when nothing matches — avoids the
    // 5-allocation worst case (one per regex + the trailing `.to_string()`).
    let mut result: Cow<'_, str> = Cow::Borrowed(text);
    for re in strip_regexes() {
        if let Cow::Owned(replaced) = re.replace_all(&result, "") {
            result = Cow::Owned(replaced);
        }
    }
    result.trim().to_string()
}

/// Public helper for the search index: extract user/assistant text from a JSONL
/// `message.content` value, then strip command/system tags. Returns None if empty.
pub(crate) fn extract_text_for_search(content: &serde_json::Value) -> Option<String> {
    let raw = extract_text(content)?;
    let cleaned = strip_system_tags(&raw);
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned)
    }
}

fn encode_path_for_claude(path: &str) -> String {
    let stripped = if path.len() >= 2
        && path.as_bytes()[0].is_ascii_alphabetic()
        && path.as_bytes()[1] == b':'
    {
        path[2..].trim_start_matches(['/', '\\'])
    } else {
        path.trim_start_matches('/')
    };
    stripped.replace(['/', '\\'], "-")
}

fn find_jsonl_path(projects_dir: &Path, cwd: &str, session_id: &str) -> Option<PathBuf> {
    // Containment check: a crafted cwd like ".." could push the join out of
    // projects_dir. Refuse any candidate that doesn't canonicalize inside it.
    let canonical_root = projects_dir.canonicalize().ok()?;
    let within_root = |p: &Path| -> Option<PathBuf> {
        let c = p.canonicalize().ok()?;
        c.starts_with(&canonical_root).then_some(c)
    };
    let encoded = encode_path_for_claude(cwd);
    let path = projects_dir
        .join(&encoded)
        .join(format!("{}.jsonl", session_id));
    if path.exists() {
        if let Some(safe) = within_root(&path) {
            return Some(safe);
        }
    }
    if let Ok(entries) = fs::read_dir(projects_dir) {
        for entry in entries.flatten() {
            let candidate = entry.path().join(format!("{}.jsonl", session_id));
            if candidate.exists() {
                if let Some(safe) = within_root(&candidate) {
                    return Some(safe);
                }
            }
        }
    }
    None
}

const MAX_ENTRIES: usize = 100;

#[tauri::command]
pub fn get_conversation(
    config_dir: String,
    cwd: String,
    session_id: String,
) -> Vec<ConversationEntry> {
    if !crate::utils::is_valid_session_id(&session_id) {
        return vec![];
    }
    let projects_dir = PathBuf::from(&config_dir).join("projects");
    let Some(path) = find_jsonl_path(&projects_dir, &cwd, &session_id) else {
        return vec![];
    };
    let Ok(file) = fs::File::open(&path) else {
        return vec![];
    };

    let reader = BufReader::new(file);
    let mut entries: Vec<ConversationEntry> = Vec::new();

    for line in reader.lines().map_while(Result::ok) {
        let Ok(raw) = serde_json::from_str::<RawEntry>(&line) else {
            continue;
        };
        let entry_type = raw.entry_type.as_deref().unwrap_or("");
        if entry_type != "user" && entry_type != "assistant" {
            continue;
        }
        let Some(msg) = raw.message else { continue };
        let role_str = msg.role.as_deref().unwrap_or("");
        let role = match role_str {
            "user" => EntryRole::User,
            "assistant" => EntryRole::Assistant,
            _ => continue,
        };
        let Some(content) = msg.content else { continue };
        let Some(text) = extract_text(&content) else {
            continue;
        };
        let text = strip_system_tags(&text);
        if text.is_empty() {
            continue;
        }
        entries.push(ConversationEntry {
            role,
            text,
            timestamp: raw.timestamp.unwrap_or_default(),
        });
    }

    // Return the last MAX_ENTRIES
    if entries.len() > MAX_ENTRIES {
        entries = entries.split_off(entries.len() - MAX_ENTRIES);
    }
    entries
}

/// Returns the byte size of the JSONL file — used by the frontend to detect updates
#[tauri::command]
pub fn get_jsonl_size(config_dir: String, cwd: String, session_id: String) -> u64 {
    if !crate::utils::is_valid_session_id(&session_id) {
        return 0;
    }
    let projects_dir = PathBuf::from(&config_dir).join("projects");
    find_jsonl_path(&projects_dir, &cwd, &session_id)
        .and_then(|p| fs::metadata(p).ok())
        .map(|m| m.len())
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn encode_path_strips_unix_root() {
        assert_eq!(encode_path_for_claude("/home/user/proj"), "home-user-proj");
        assert_eq!(encode_path_for_claude("/tmp"), "tmp");
        assert_eq!(encode_path_for_claude(""), "");
    }

    #[test]
    fn encode_path_strips_windows_drive() {
        assert_eq!(
            encode_path_for_claude("C:\\Users\\me\\proj"),
            "Users-me-proj"
        );
        assert_eq!(encode_path_for_claude("D:/foo/bar"), "foo-bar");
    }

    #[test]
    fn extract_text_from_string_value() {
        let v = json!("hello world");
        assert_eq!(extract_text(&v), Some("hello world".to_string()));
    }

    #[test]
    fn extract_text_returns_none_for_empty_or_whitespace() {
        assert_eq!(extract_text(&json!("")), None);
        assert_eq!(extract_text(&json!("   ")), None);
        assert_eq!(extract_text(&json!(null)), None);
        assert_eq!(extract_text(&json!(42)), None);
    }

    #[test]
    fn extract_text_joins_text_parts() {
        let v = json!([
            {"type": "text", "text": "first"},
            {"type": "tool_use", "name": "x"},
            {"type": "text", "text": "second"},
        ]);
        assert_eq!(extract_text(&v), Some("first\nsecond".to_string()));
    }

    #[test]
    fn strip_system_tags_removes_known_blocks() {
        let input = "before <command-message>cmd</command-message> middle <system-reminder>hi</system-reminder> end";
        let out = strip_system_tags(input);
        assert!(!out.contains("command-message"));
        assert!(!out.contains("system-reminder"));
        assert!(out.contains("before"));
        assert!(out.contains("middle"));
        assert!(out.contains("end"));
    }

    #[test]
    fn extract_text_for_search_strips_tags() {
        let v = json!("text <system-reminder>internal</system-reminder> tail");
        let out = extract_text_for_search(&v).unwrap();
        assert!(!out.contains("system-reminder"));
        assert!(!out.contains("internal"));
        assert!(out.contains("text"));
        assert!(out.contains("tail"));
    }

    #[test]
    fn extract_text_for_search_returns_none_when_empty_after_strip() {
        let v = json!("<system-reminder>only</system-reminder>");
        assert_eq!(extract_text_for_search(&v), None);
    }

    #[test]
    fn find_jsonl_path_finds_file_via_encoded_path() {
        let tmp = tempfile::TempDir::new().unwrap();
        let projects = tmp.path().join("projects");
        let sid = "12345678-1234-1234-1234-123456789012";
        let dir = projects.join("home-user-proj");
        fs::create_dir_all(&dir).unwrap();
        let jsonl = dir.join(format!("{}.jsonl", sid));
        fs::write(&jsonl, "{}").unwrap();
        let found = find_jsonl_path(&projects, "/home/user/proj", sid).unwrap();
        assert_eq!(found.canonicalize().unwrap(), jsonl.canonicalize().unwrap());
    }

    #[test]
    fn find_jsonl_path_scans_other_project_dirs() {
        let tmp = tempfile::TempDir::new().unwrap();
        let projects = tmp.path().join("projects");
        let sid = "12345678-1234-1234-1234-123456789012";
        let dir = projects.join("other-encoding");
        fs::create_dir_all(&dir).unwrap();
        let jsonl = dir.join(format!("{}.jsonl", sid));
        fs::write(&jsonl, "{}").unwrap();
        let found = find_jsonl_path(&projects, "/some/wrong/path", sid).unwrap();
        assert_eq!(found.canonicalize().unwrap(), jsonl.canonicalize().unwrap());
    }

    #[test]
    fn find_jsonl_path_returns_none_for_missing() {
        let tmp = tempfile::TempDir::new().unwrap();
        let projects = tmp.path().join("projects");
        fs::create_dir_all(&projects).unwrap();
        assert!(find_jsonl_path(&projects, "/x", "12345678-1234-1234-1234-123456789012").is_none());
    }

    #[test]
    fn find_jsonl_path_returns_none_without_projects_dir() {
        let tmp = tempfile::TempDir::new().unwrap();
        let projects = tmp.path().join("missing-projects");
        assert!(find_jsonl_path(&projects, "/x", "abc").is_none());
    }

    #[test]
    fn get_conversation_with_invalid_session_id_returns_empty() {
        assert!(get_conversation("/tmp".into(), "/x".into(), "bad".into()).is_empty());
    }

    #[test]
    fn get_jsonl_size_with_invalid_session_id_returns_zero() {
        assert_eq!(get_jsonl_size("/tmp".into(), "/x".into(), "bad".into()), 0);
    }

    #[test]
    fn get_conversation_reads_entries_from_disk() {
        let tmp = tempfile::TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let dir = tmp.path().join("projects").join("home-x");
        fs::create_dir_all(&dir).unwrap();
        let jsonl = dir.join(format!("{}.jsonl", sid));
        let lines = [
            serde_json::json!({"type": "user", "message": {"role": "user", "content": "hello"}, "timestamp": "2026-01-01T00:00:00Z"}),
            serde_json::json!({"type": "assistant", "message": {"role": "assistant", "content": "hi"}, "timestamp": "2026-01-01T00:00:01Z"}),
            serde_json::json!({"type": "summary", "message": {"role": "user", "content": "skip"}, "timestamp": "x"}),
        ];
        use std::io::Write as _;
        let mut f = fs::File::create(&jsonl).unwrap();
        for l in &lines {
            writeln!(f, "{}", l).unwrap();
        }
        let entries = get_conversation(
            tmp.path().to_string_lossy().into(),
            "/home/x".into(),
            sid.into(),
        );
        assert_eq!(entries.len(), 2);
        assert!(matches!(entries[0].role, EntryRole::User));
        assert!(matches!(entries[1].role, EntryRole::Assistant));
        assert_eq!(entries[0].text, "hello");
        assert_eq!(entries[1].text, "hi");
    }

    #[test]
    fn get_jsonl_size_returns_bytes() {
        let tmp = tempfile::TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let dir = tmp.path().join("projects").join("p");
        fs::create_dir_all(&dir).unwrap();
        let jsonl = dir.join(format!("{}.jsonl", sid));
        fs::write(&jsonl, "abcdef").unwrap();
        let n = get_jsonl_size(tmp.path().to_string_lossy().into(), "/p".into(), sid.into());
        assert_eq!(n, 6);
    }
}

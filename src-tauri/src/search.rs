use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use crate::journal::{self, RawEntry};
use crate::utils::{file_mtime_ms, is_valid_session_id, project_name_from_cwd};

#[derive(Debug, Serialize, Deserialize, Clone)]
struct IndexEntry {
    project_name: String,
    cwd: String,
    mtime: i64,
    last_modified: i64,
    text: String,
}

#[derive(Debug, Default, Deserialize)]
struct IndexFile {
    entries: HashMap<String, IndexEntry>,
}

/// Borrowed serialization view — `IndexFile` itself owns the entries, but on
/// save we don't want to clone the whole map just to serialize.
#[derive(Serialize)]
struct IndexFileRef<'a> {
    entries: &'a HashMap<String, IndexEntry>,
}

#[derive(Debug, Serialize, Clone)]
pub struct SearchHit {
    pub session_id: String,
    pub project_name: String,
    pub cwd: String,
    pub snippet: String,
    pub match_count: u32,
    pub last_modified: i64,
}

pub struct SearchIndex {
    entries: HashMap<String, IndexEntry>,
    index_path: PathBuf,
    projects_dir: PathBuf,
}

/// Extract user+assistant text from a JSONL file. Returns concatenated text and
/// the cwd discovered in the header.
fn extract_searchable_text(path: &Path) -> Option<(String, String)> {
    let file = fs::File::open(path).ok()?;
    let reader = BufReader::new(file);
    let mut text = String::new();
    let mut cwd: Option<String> = None;
    for line in reader.lines().map_while(Result::ok) {
        let Ok(raw) = serde_json::from_str::<RawEntry>(&line) else {
            continue;
        };
        if cwd.is_none() {
            if let Some(c) = raw.cwd.clone() {
                cwd = Some(c);
            }
        }
        let entry_type = raw.entry_type.as_deref().unwrap_or("");
        if entry_type != "user" && entry_type != "assistant" {
            continue;
        }
        if raw.is_meta.unwrap_or(false) {
            continue;
        }
        let Some(message) = raw.message.as_ref() else {
            continue;
        };
        let Some(content) = message.content.as_ref() else {
            continue;
        };
        if let Some(t) = journal::extract_text_for_search(content) {
            if !text.is_empty() {
                text.push('\n');
            }
            text.push_str(&t);
        }
    }
    Some((text, cwd.unwrap_or_default()))
}

impl SearchIndex {
    pub fn load(config_dir: &Path) -> Self {
        let manager_dir = config_dir.join("manager");
        let _ = fs::create_dir_all(&manager_dir);
        let index_path = manager_dir.join("search-index.json");
        let entries = fs::read_to_string(&index_path)
            .ok()
            .and_then(|s| serde_json::from_str::<IndexFile>(&s).ok())
            .map(|f| f.entries)
            .unwrap_or_default();
        Self {
            entries,
            index_path,
            projects_dir: config_dir.join("projects"),
        }
    }

    fn save(&self) {
        let file = IndexFileRef {
            entries: &self.entries,
        };
        if let Ok(json) = serde_json::to_string(&file) {
            let _ = fs::write(&self.index_path, json);
        }
    }

    /// Walk projects dir, add/update entries whose mtime changed, drop deleted.
    pub fn refresh(&mut self) {
        let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
        let Ok(project_entries) = fs::read_dir(&self.projects_dir) else {
            return;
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
                let session_id = session_path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("")
                    .to_string();
                if !is_valid_session_id(&session_id) {
                    continue;
                }
                seen.insert(session_id.clone());
                let mtime = file_mtime_ms(&session_path);
                if let Some(existing) = self.entries.get(&session_id) {
                    if existing.mtime == mtime {
                        continue;
                    }
                }
                let Some((text, cwd)) = extract_searchable_text(&session_path) else {
                    continue;
                };
                let project_name = project_name_from_cwd(&cwd);
                self.entries.insert(
                    session_id,
                    IndexEntry {
                        project_name,
                        cwd,
                        mtime,
                        last_modified: mtime,
                        text,
                    },
                );
            }
        }
        // Drop entries whose files were deleted/archived off disk.
        self.entries.retain(|id, _| seen.contains(id));
        self.save();
    }

    pub fn search(&self, query: &str, limit: usize) -> Vec<SearchHit> {
        if query.is_empty() {
            return vec![];
        }
        // Case-insensitive regex matches against the *original* text — byte
        // offsets in the match align with `entry.text` directly, so the
        // snippet window doesn't need a lowercase→original char-index dance.
        // This also handles Unicode case-folding (e.g. `İ`→`i`) correctly.
        let Ok(re) = regex::RegexBuilder::new(&regex::escape(query))
            .case_insensitive(true)
            .build()
        else {
            return vec![];
        };
        let mut hits: Vec<SearchHit> = Vec::new();
        for (session_id, entry) in &self.entries {
            let mut count: u32 = 0;
            let mut first_idx: Option<usize> = None;
            for m in re.find_iter(&entry.text) {
                if first_idx.is_none() {
                    first_idx = Some(m.start());
                }
                count += 1;
                if count >= MAX_MATCHES_PER_ENTRY {
                    break;
                }
            }
            if count == 0 {
                continue;
            }
            let snippet = build_snippet(&entry.text, first_idx.unwrap_or(0), query.len());
            hits.push(SearchHit {
                session_id: session_id.clone(),
                project_name: entry.project_name.clone(),
                cwd: entry.cwd.clone(),
                snippet,
                match_count: count,
                last_modified: entry.last_modified,
            });
        }
        hits.sort_by_key(|h| std::cmp::Reverse(h.last_modified));
        hits.truncate(limit);
        hits
    }
}

const MAX_MATCHES_PER_ENTRY: u32 = 50;
const SNIPPET_WINDOW: usize = 60;

/// Build a `…surrounding text…` snippet centred on the byte offset `match_idx`
/// in `text`. Walks `char_indices` to find the character boundary at or after
/// `match_idx`, then expands `SNIPPET_WINDOW` chars in each direction. Avoids
/// allocating a full `Vec<char>` copy of the text.
fn build_snippet(text: &str, match_idx: usize, match_len: usize) -> String {
    if text.is_empty() {
        return String::new();
    }

    // Find char index corresponding to byte index `match_idx`.
    let mut approx_char_idx = 0usize;
    let mut total_chars = 0usize;
    for (char_idx, (byte_pos, _)) in text.char_indices().enumerate() {
        total_chars = char_idx + 1;
        if byte_pos >= match_idx && approx_char_idx == 0 && char_idx > 0 {
            approx_char_idx = char_idx;
        }
    }
    // Fall back: if match_idx is past the end (or text starts with the match),
    // keep approx_char_idx = 0 (start of text).
    if approx_char_idx == 0 && match_idx > 0 {
        approx_char_idx = total_chars.saturating_sub(1);
    }

    let start_char = approx_char_idx.saturating_sub(SNIPPET_WINDOW);
    let end_char = (approx_char_idx + match_len + SNIPPET_WINDOW).min(total_chars);

    // Second pass: extract byte range [start_byte..end_byte) for the char range.
    let mut start_byte = text.len();
    let mut end_byte = text.len();
    for (char_idx, (byte_pos, _)) in text.char_indices().enumerate() {
        if char_idx == start_char {
            start_byte = byte_pos;
        }
        if char_idx == end_char {
            end_byte = byte_pos;
            break;
        }
    }

    let mut snippet = text[start_byte..end_byte].replace('\n', " ");
    snippet = snippet.trim().to_string();
    if start_char > 0 {
        snippet = format!("…{snippet}");
    }
    if end_char < total_chars {
        snippet.push('…');
    }
    snippet
}

pub type SearchIndexState = Mutex<HashMap<String, SearchIndex>>;

#[tauri::command]
pub fn search_conversations(
    config_dir: String,
    query: String,
    limit: Option<usize>,
    state: tauri::State<SearchIndexState>,
) -> Vec<SearchHit> {
    if query.trim().len() < 2 {
        return vec![];
    }
    let mut map = state.lock().unwrap();
    let index = map
        .entry(config_dir.clone())
        .or_insert_with(|| SearchIndex::load(Path::new(&config_dir)));
    index.refresh();
    index.search(query.trim(), limit.unwrap_or(50))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::TempDir;

    fn write_jsonl(dir: &Path, filename: &str, lines: &[serde_json::Value]) -> PathBuf {
        fs::create_dir_all(dir).unwrap();
        let path = dir.join(filename);
        let mut f = fs::File::create(&path).unwrap();
        for l in lines {
            writeln!(f, "{}", l).unwrap();
        }
        path
    }

    #[test]
    fn snippet_around_short_text() {
        let text = "hello world this is searchable text";
        let s = build_snippet(text, 6, 5);
        assert!(s.contains("world"));
    }

    #[test]
    fn snippet_truncates_with_ellipses_for_long_text() {
        let prefix = "a".repeat(200);
        let suffix = "z".repeat(200);
        let text = format!("{} needle {}", prefix, suffix);
        let s = build_snippet(&text, prefix.len() + 1, "needle".len());
        assert!(s.starts_with("…"));
        assert!(s.ends_with("…"));
        assert!(s.contains("needle"));
    }

    #[test]
    fn extract_searchable_text_strips_meta_and_non_user_assistant() {
        let tmp = TempDir::new().unwrap();
        let path = write_jsonl(
            tmp.path(),
            "x.jsonl",
            &[
                serde_json::json!({"type": "user", "cwd": "/c", "message": {"content": "hello"}}),
                serde_json::json!({"type": "user", "isMeta": true, "message": {"content": "meta"}}),
                serde_json::json!({"type": "tool_use", "message": {"content": "tool"}}),
                serde_json::json!({"type": "assistant", "message": {"content": "world"}}),
            ],
        );
        let (text, cwd) = extract_searchable_text(&path).unwrap();
        assert!(text.contains("hello"));
        assert!(text.contains("world"));
        assert!(!text.contains("meta"));
        assert!(!text.contains("tool"));
        assert_eq!(cwd, "/c");
    }

    #[test]
    fn extract_searchable_text_returns_none_for_missing_file() {
        let tmp = TempDir::new().unwrap();
        let result = extract_searchable_text(&tmp.path().join("missing.jsonl"));
        assert!(result.is_none());
    }

    #[test]
    fn search_index_load_creates_manager_dir() {
        let tmp = TempDir::new().unwrap();
        let _ = SearchIndex::load(tmp.path());
        assert!(tmp.path().join("manager").exists());
    }

    #[test]
    fn search_index_refresh_indexes_jsonl_files() {
        let tmp = TempDir::new().unwrap();
        let session_id = "12345678-1234-1234-1234-123456789012";
        let projects_dir = tmp.path().join("projects").join("home-user-proj");
        write_jsonl(
            &projects_dir,
            &format!("{}.jsonl", session_id),
            &[serde_json::json!({
                "type": "user",
                "cwd": "/home/user/proj",
                "message": {"content": "searchable needle haystack"},
            })],
        );

        let mut index = SearchIndex::load(tmp.path());
        index.refresh();
        let hits = index.search("needle", 10);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].session_id, session_id);
        assert!(hits[0].snippet.contains("needle"));
        assert_eq!(hits[0].match_count, 1);
    }

    #[test]
    fn search_index_refresh_drops_deleted_entries() {
        let tmp = TempDir::new().unwrap();
        let session_id = "12345678-1234-1234-1234-123456789012";
        let projects_dir = tmp.path().join("projects").join("p");
        let jsonl = write_jsonl(
            &projects_dir,
            &format!("{}.jsonl", session_id),
            &[serde_json::json!({
                "type": "user",
                "cwd": "/p",
                "message": {"content": "first"},
            })],
        );

        let mut index = SearchIndex::load(tmp.path());
        index.refresh();
        assert_eq!(index.search("first", 10).len(), 1);

        fs::remove_file(&jsonl).unwrap();
        index.refresh();
        assert_eq!(index.search("first", 10).len(), 0);
    }

    #[test]
    fn search_index_ignores_non_uuid_filenames() {
        let tmp = TempDir::new().unwrap();
        let projects_dir = tmp.path().join("projects").join("p");
        write_jsonl(
            &projects_dir,
            "not-a-uuid.jsonl",
            &[serde_json::json!({"type": "user", "cwd": "/p", "message": {"content": "skip"}})],
        );
        let mut index = SearchIndex::load(tmp.path());
        index.refresh();
        assert!(index.search("skip", 10).is_empty());
    }

    #[test]
    fn search_with_empty_query_returns_empty() {
        let tmp = TempDir::new().unwrap();
        let index = SearchIndex::load(tmp.path());
        assert!(index.search("", 10).is_empty());
    }

    #[test]
    fn search_results_sorted_by_recency() {
        let tmp = TempDir::new().unwrap();
        let sid_old = "11111111-1111-1111-1111-111111111111";
        let sid_new = "22222222-2222-2222-2222-222222222222";
        let projects_dir = tmp.path().join("projects").join("p");
        write_jsonl(
            &projects_dir,
            &format!("{}.jsonl", sid_old),
            &[serde_json::json!({"type": "user", "cwd": "/p", "message": {"content": "find"}})],
        );
        // Ensure mtime differs by sleeping a bit
        std::thread::sleep(std::time::Duration::from_millis(10));
        write_jsonl(
            &projects_dir,
            &format!("{}.jsonl", sid_new),
            &[serde_json::json!({"type": "user", "cwd": "/p", "message": {"content": "find"}})],
        );
        let mut index = SearchIndex::load(tmp.path());
        index.refresh();
        let hits = index.search("find", 10);
        assert_eq!(hits.len(), 2);
        assert_eq!(hits[0].session_id, sid_new);
        assert_eq!(hits[1].session_id, sid_old);
    }

    #[test]
    fn search_respects_limit() {
        let tmp = TempDir::new().unwrap();
        let projects_dir = tmp.path().join("projects").join("p");
        for i in 0..3 {
            let sid = format!("{:0>32}-aaaa", i);
            // make sure id is 36 chars
            let sid = format!("{}{}", &sid[..32], "-aaaa");
            let sid = format!("{}{}", &sid[..32], "-aaaa")[..36].to_string();
            let _ = sid;
        }
        // Easier: just create 3 valid UUIDs
        let sids = [
            "aaaaaaaa-1111-1111-1111-111111111111",
            "bbbbbbbb-2222-2222-2222-222222222222",
            "cccccccc-3333-3333-3333-333333333333",
        ];
        for sid in sids {
            write_jsonl(
                &projects_dir,
                &format!("{}.jsonl", sid),
                &[serde_json::json!({
                    "type": "user",
                    "cwd": "/p",
                    "message": {"content": "common"},
                })],
            );
        }
        let mut index = SearchIndex::load(tmp.path());
        index.refresh();
        assert_eq!(index.search("common", 2).len(), 2);
    }

    #[test]
    fn search_index_persists_across_load() {
        let tmp = TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let projects_dir = tmp.path().join("projects").join("p");
        write_jsonl(
            &projects_dir,
            &format!("{}.jsonl", sid),
            &[
                serde_json::json!({"type": "user", "cwd": "/p", "message": {"content": "persisted"}}),
            ],
        );
        let mut first = SearchIndex::load(tmp.path());
        first.refresh();
        assert_eq!(first.search("persisted", 10).len(), 1);

        let second = SearchIndex::load(tmp.path());
        assert_eq!(second.search("persisted", 10).len(), 1);
    }

    #[test]
    fn refresh_skips_when_mtime_unchanged() {
        let tmp = TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let projects_dir = tmp.path().join("projects").join("p");
        write_jsonl(
            &projects_dir,
            &format!("{}.jsonl", sid),
            &[serde_json::json!({"type": "user", "cwd": "/p", "message": {"content": "first"}})],
        );
        let mut index = SearchIndex::load(tmp.path());
        index.refresh();
        // Refresh again without modification — entry stays
        index.refresh();
        assert_eq!(index.search("first", 10).len(), 1);
    }

    #[test]
    fn search_index_load_with_invalid_json_returns_empty_entries() {
        let tmp = TempDir::new().unwrap();
        let manager_dir = tmp.path().join("manager");
        fs::create_dir_all(&manager_dir).unwrap();
        fs::write(manager_dir.join("search-index.json"), "not json").unwrap();
        let index = SearchIndex::load(tmp.path());
        assert!(index.search("anything", 10).is_empty());
    }

    #[test]
    fn refresh_with_missing_projects_dir_no_op() {
        let tmp = TempDir::new().unwrap();
        let mut index = SearchIndex::load(tmp.path());
        // No projects dir created — refresh should not crash
        index.refresh();
        assert!(index.search("x", 10).is_empty());
    }

    #[test]
    fn snippet_at_start_of_text() {
        let s = build_snippet("needle in the haystack", 0, 6);
        assert!(s.starts_with("needle"));
        assert!(!s.starts_with("…"));
    }

    #[test]
    fn snippet_at_end_of_text() {
        let text = format!("{} needle", "x".repeat(100));
        let s = build_snippet(&text, text.len() - 6, 6);
        assert!(s.ends_with("needle"));
        assert!(s.starts_with("…"));
    }

    #[test]
    fn snippet_replaces_newlines_with_spaces() {
        let s = build_snippet("first\nsecond\nthird", 6, 6);
        assert!(!s.contains('\n'));
        assert!(s.contains("second"));
    }

    #[test]
    fn extract_searchable_text_with_array_content() {
        let tmp = TempDir::new().unwrap();
        let path = write_jsonl(
            tmp.path(),
            "x.jsonl",
            &[serde_json::json!({
                "type": "user",
                "cwd": "/c",
                "message": {
                    "content": [
                        {"type": "text", "text": "alpha"},
                        {"type": "tool_use", "name": "x"},
                        {"type": "text", "text": "beta"},
                    ],
                },
            })],
        );
        let (text, _) = extract_searchable_text(&path).unwrap();
        assert!(text.contains("alpha"));
        assert!(text.contains("beta"));
    }

    #[test]
    fn extract_searchable_text_skips_unparseable_lines() {
        let tmp = TempDir::new().unwrap();
        let path = tmp.path().join("x.jsonl");
        std::fs::write(
            &path,
            "not json\n{\"type\":\"user\",\"cwd\":\"/c\",\"message\":{\"content\":\"hi\"}}\n",
        )
        .unwrap();
        let (text, cwd) = extract_searchable_text(&path).unwrap();
        assert!(text.contains("hi"));
        assert_eq!(cwd, "/c");
    }

    #[test]
    fn extract_searchable_text_skips_entries_without_message() {
        let tmp = TempDir::new().unwrap();
        let path = write_jsonl(
            tmp.path(),
            "x.jsonl",
            &[
                serde_json::json!({"type": "user", "cwd": "/c"}),
                serde_json::json!({"type": "user", "cwd": "/c", "message": {}}),
                serde_json::json!({"type": "user", "cwd": "/c", "message": {"content": "ok"}}),
            ],
        );
        let (text, _) = extract_searchable_text(&path).unwrap();
        assert_eq!(text, "ok");
    }
}

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Default, Clone, PartialEq, Eq)]
pub struct SessionMeta {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub display_name: Option<String>,
    #[serde(default)]
    pub archived: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pending_rename: Option<String>,
}

pub type MetadataStore = HashMap<String, SessionMeta>;

fn metadata_path() -> Option<PathBuf> {
    crate::utils::manager_config_dir().map(|d| d.join("metadata.json"))
}

pub fn load() -> MetadataStore {
    let new_path = metadata_path();
    if let Some(ref new) = new_path {
        if !new.exists() {
            if let Some(old) = dirs_next::home_dir()
                .map(|h| h.join(".claude").join("manager").join("metadata.json"))
            {
                if old.exists() {
                    if let Some(parent) = new.parent() {
                        let _ = fs::create_dir_all(parent);
                    }
                    let _ = fs::copy(&old, new);
                }
            }
        }
    }

    if let Some(path) = new_path {
        return load_from(&path);
    }
    MetadataStore::default()
}

pub(crate) fn load_from(path: &Path) -> MetadataStore {
    if let Ok(content) = fs::read_to_string(path) {
        if let Ok(store) = serde_json::from_str::<MetadataStore>(&content) {
            return store;
        }
    }
    MetadataStore::default()
}

fn save(store: &MetadataStore) {
    if let Some(path) = metadata_path() {
        save_to(&path, store);
    }
}

pub(crate) fn save_to(path: &Path, store: &MetadataStore) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(content) = serde_json::to_string_pretty(store) {
        let _ = fs::write(path, content);
    }
}

fn with_metadata(f: impl FnOnce(&mut MetadataStore)) {
    let mut store = load();
    f(&mut store);
    save(&store);
}

/// Apply a rename to the store. Empty/whitespace-only names clear the value.
pub(crate) fn apply_rename(store: &mut MetadataStore, session_id: String, name: &str) {
    let entry = store.entry(session_id).or_default();
    let trimmed = name.trim();
    let value = if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    };
    entry.pending_rename = value.clone();
    entry.display_name = value;
}

pub(crate) fn apply_clear_pending_rename(store: &mut MetadataStore, session_id: &str) {
    if let Some(entry) = store.get_mut(session_id) {
        entry.pending_rename = None;
    }
}

pub(crate) fn apply_archive(store: &mut MetadataStore, session_id: String, archived: bool) {
    store.entry(session_id).or_default().archived = archived;
}

#[tauri::command]
pub fn rename_session(session_id: String, name: String) -> Result<(), String> {
    with_metadata(|store| apply_rename(store, session_id, &name));
    Ok(())
}

#[tauri::command]
pub fn clear_pending_rename(session_id: String) -> Result<(), String> {
    with_metadata(|store| apply_clear_pending_rename(store, &session_id));
    Ok(())
}

#[tauri::command]
pub fn archive_session(session_id: String, archived: bool) -> Result<(), String> {
    with_metadata(|store| apply_archive(store, session_id, archived));
    Ok(())
}

#[tauri::command]
pub fn delete_session(config_dir: String, session_id: String) -> Result<(), String> {
    if !crate::utils::is_valid_session_id(&session_id) {
        return Err("Invalid session ID".to_string());
    }
    let config_path = PathBuf::from(&config_dir);

    // Delete the JSONL conversation file
    let projects_dir = config_path.join("projects");
    if let Ok(canonical_projects) = projects_dir.canonicalize() {
        if let Ok(project_entries) = fs::read_dir(&projects_dir) {
            for entry in project_entries.flatten() {
                let jsonl_path = entry.path().join(format!("{}.jsonl", session_id));
                if !jsonl_path.exists() {
                    continue;
                }
                // Only break after a successful canonicalize+remove; a dangling
                // symlink or symlink-escape in the first project dir must not
                // prevent us from finding the real file in another project dir.
                if let Ok(canonical_target) = jsonl_path.canonicalize() {
                    if canonical_target.starts_with(&canonical_projects)
                        && fs::remove_file(&canonical_target).is_ok()
                    {
                        break;
                    }
                }
            }
        }
    }

    // Delete the pid file (sessions/{pid}.json) that references this session_id
    let sessions_dir = config_path.join("sessions");
    if let Ok(entries) = fs::read_dir(&sessions_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            if let Ok(content) = fs::read_to_string(&path) {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                    if val.get("sessionId").and_then(|v| v.as_str()) == Some(&session_id) {
                        let _ = fs::remove_file(&path);
                        break;
                    }
                }
            }
        }
    }

    with_metadata(|store| {
        store.remove(&session_id);
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn fresh_store() -> MetadataStore {
        MetadataStore::default()
    }

    #[test]
    fn apply_rename_sets_both_display_and_pending() {
        let mut s = fresh_store();
        apply_rename(&mut s, "id1".into(), "  My Session  ");
        let e = s.get("id1").expect("entry exists");
        assert_eq!(e.display_name.as_deref(), Some("My Session"));
        assert_eq!(e.pending_rename.as_deref(), Some("My Session"));
    }

    #[test]
    fn apply_rename_empty_clears_value() {
        let mut s = fresh_store();
        s.insert(
            "id1".into(),
            SessionMeta {
                display_name: Some("old".into()),
                pending_rename: Some("old".into()),
                archived: false,
            },
        );
        apply_rename(&mut s, "id1".into(), "   ");
        let e = s.get("id1").unwrap();
        assert_eq!(e.display_name, None);
        assert_eq!(e.pending_rename, None);
    }

    #[test]
    fn apply_clear_pending_rename_only_clears_pending() {
        let mut s = fresh_store();
        s.insert(
            "id1".into(),
            SessionMeta {
                display_name: Some("name".into()),
                pending_rename: Some("name".into()),
                archived: false,
            },
        );
        apply_clear_pending_rename(&mut s, "id1");
        let e = s.get("id1").unwrap();
        assert_eq!(e.display_name.as_deref(), Some("name"));
        assert_eq!(e.pending_rename, None);
    }

    #[test]
    fn apply_clear_pending_rename_noop_for_missing_entry() {
        let mut s = fresh_store();
        apply_clear_pending_rename(&mut s, "ghost");
        assert!(s.is_empty());
    }

    #[test]
    fn apply_archive_sets_flag() {
        let mut s = fresh_store();
        apply_archive(&mut s, "id1".into(), true);
        assert!(s.get("id1").unwrap().archived);
        apply_archive(&mut s, "id1".into(), false);
        assert!(!s.get("id1").unwrap().archived);
    }

    #[test]
    fn save_and_load_round_trips_via_tempdir() {
        let tmp = TempDir::new().unwrap();
        let path = tmp.path().join("metadata.json");
        let mut s = fresh_store();
        apply_rename(&mut s, "abc".into(), "Test");
        apply_archive(&mut s, "abc".into(), true);
        save_to(&path, &s);
        assert!(path.exists());
        let loaded = load_from(&path);
        assert_eq!(loaded.get("abc"), s.get("abc"));
    }

    #[test]
    fn load_from_missing_file_returns_empty() {
        let tmp = TempDir::new().unwrap();
        let missing = tmp.path().join("missing.json");
        assert!(load_from(&missing).is_empty());
    }

    #[test]
    fn load_from_invalid_json_returns_empty() {
        let tmp = TempDir::new().unwrap();
        let path = tmp.path().join("metadata.json");
        fs::write(&path, "not json").unwrap();
        assert!(load_from(&path).is_empty());
    }

    #[test]
    fn save_to_creates_parent_dirs() {
        let tmp = TempDir::new().unwrap();
        let nested = tmp.path().join("nested").join("dir").join("metadata.json");
        let s = fresh_store();
        save_to(&nested, &s);
        assert!(nested.exists());
    }

    #[test]
    fn delete_session_rejects_invalid_session_id() {
        let result = delete_session("/tmp".into(), "not-a-uuid".into());
        assert!(result.is_err());
    }

    #[test]
    fn delete_session_removes_jsonl_file_inside_projects_dir() {
        let tmp = TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let project_dir = tmp.path().join("projects").join("home-x");
        fs::create_dir_all(&project_dir).unwrap();
        let jsonl = project_dir.join(format!("{}.jsonl", sid));
        fs::write(&jsonl, "{}").unwrap();
        delete_session(tmp.path().to_string_lossy().to_string(), sid.into()).unwrap();
        assert!(!jsonl.exists());
    }

    #[test]
    fn delete_session_removes_pid_file_referencing_session() {
        let tmp = TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let sessions_dir = tmp.path().join("sessions");
        fs::create_dir_all(&sessions_dir).unwrap();
        let pid_file = sessions_dir.join("123.json");
        fs::write(
            &pid_file,
            format!(r#"{{"sessionId":"{}","pid":123,"cwd":"/x"}}"#, sid),
        )
        .unwrap();
        delete_session(tmp.path().to_string_lossy().to_string(), sid.into()).unwrap();
        assert!(!pid_file.exists());
    }

    #[test]
    fn delete_session_ignores_non_json_files_in_sessions_dir() {
        let tmp = TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let sessions_dir = tmp.path().join("sessions");
        fs::create_dir_all(&sessions_dir).unwrap();
        let txt = sessions_dir.join("readme.txt");
        fs::write(&txt, "ignore").unwrap();
        delete_session(tmp.path().to_string_lossy().to_string(), sid.into()).unwrap();
        assert!(txt.exists());
    }

    #[test]
    fn delete_session_skips_pid_file_for_different_session() {
        let tmp = TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let other = "ffffffff-ffff-ffff-ffff-ffffffffffff";
        let sessions_dir = tmp.path().join("sessions");
        fs::create_dir_all(&sessions_dir).unwrap();
        let pid_file = sessions_dir.join("999.json");
        fs::write(
            &pid_file,
            format!(r#"{{"sessionId":"{}","pid":999,"cwd":"/x"}}"#, other),
        )
        .unwrap();
        delete_session(tmp.path().to_string_lossy().to_string(), sid.into()).unwrap();
        assert!(pid_file.exists());
    }

    #[test]
    fn delete_session_skips_pid_file_with_invalid_json() {
        let tmp = TempDir::new().unwrap();
        let sid = "12345678-1234-1234-1234-123456789012";
        let sessions_dir = tmp.path().join("sessions");
        fs::create_dir_all(&sessions_dir).unwrap();
        let pid_file = sessions_dir.join("888.json");
        fs::write(&pid_file, "not json").unwrap();
        delete_session(tmp.path().to_string_lossy().to_string(), sid.into()).unwrap();
        assert!(pid_file.exists());
    }

    #[test]
    fn rename_session_command_wraps_apply_rename() {
        rename_session("test-id".into(), "  hi  ".into()).unwrap();
    }

    #[test]
    fn clear_pending_rename_command_wraps_apply() {
        clear_pending_rename("test-id".into()).unwrap();
    }

    #[test]
    fn archive_session_command_wraps_apply() {
        archive_session("test-id".into(), true).unwrap();
    }
}

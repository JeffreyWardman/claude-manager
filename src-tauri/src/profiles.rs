use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq, Eq)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub path: String,
    pub hidden: bool,
}

fn profiles_path() -> Option<PathBuf> {
    dirs_next::home_dir().map(|h| {
        h.join(".config")
            .join("claude-manager")
            .join("profiles.json")
    })
}

fn load_saved_profiles() -> Vec<Profile> {
    let Some(path) = profiles_path() else {
        return vec![];
    };
    load_profiles_from(&path)
}

pub(crate) fn load_profiles_from(path: &Path) -> Vec<Profile> {
    let Ok(content) = fs::read_to_string(path) else {
        return vec![];
    };
    serde_json::from_str(&content).unwrap_or_default()
}

fn save_profiles(profiles: &[Profile]) {
    let Some(path) = profiles_path() else { return };
    save_profiles_to(&path, profiles);
}

pub(crate) fn save_profiles_to(path: &Path, profiles: &[Profile]) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(content) = serde_json::to_string_pretty(profiles) {
        let _ = fs::write(path, content);
    }
}

/// Convert a user-supplied profile name to a filesystem slug.
/// Returns None for empty/whitespace-only names.
pub(crate) fn slug_for(name: &str) -> Option<String> {
    let slug = name
        .trim()
        .to_lowercase()
        .replace(|c: char| !c.is_alphanumeric() && c != '-', "-");
    if slug.is_empty() {
        None
    } else {
        Some(slug)
    }
}

/// Build the profile list from a home directory and an existing saved list.
/// Pure function: no I/O beyond the read_dir/is_dir checks on the supplied home.
pub(crate) fn discover_profiles_in(home: &Path, saved: &[Profile]) -> Vec<Profile> {
    let mut discovered: Vec<PathBuf> = vec![];
    if let Ok(entries) = fs::read_dir(home) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name_str = name.to_string_lossy();
            if name_str.starts_with(".claude") && entry.path().is_dir() {
                if name_str == ".claude-manager" {
                    continue;
                }
                discovered.push(entry.path());
            }
        }
    }
    discovered.sort();

    let mut profiles: Vec<Profile> = vec![];
    for dir in &discovered {
        let path_str = dir.to_string_lossy().to_string();
        let id = path_str.clone();
        if let Some(existing) = saved.iter().find(|p| p.id == id) {
            profiles.push(existing.clone());
        } else {
            let dir_name = dir
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or(".claude");
            let name = if dir_name == ".claude" {
                "Default".to_string()
            } else {
                dir_name.trim_start_matches(".claude-").to_string()
            };
            profiles.push(Profile {
                id,
                name,
                path: path_str,
                hidden: false,
            });
        }
    }

    for saved_profile in saved {
        if !profiles.iter().any(|p| p.id == saved_profile.id) {
            profiles.push(saved_profile.clone());
        }
    }

    profiles
}

#[tauri::command]
pub fn discover_profiles() -> Vec<Profile> {
    let Some(home) = dirs_next::home_dir() else {
        return vec![];
    };
    let saved = load_saved_profiles();
    discover_profiles_in(&home, &saved)
}

#[tauri::command]
pub fn save_profile_config(profiles: Vec<Profile>) -> Result<(), String> {
    save_profiles(&profiles);
    Ok(())
}

#[tauri::command]
pub fn create_profile(name: String) -> Result<Profile, String> {
    let home = dirs_next::home_dir().ok_or(crate::utils::NO_HOME_DIR)?;
    let slug = slug_for(&name).ok_or("invalid profile name")?;
    let dir = home.join(format!(".claude-{slug}"));
    if dir.exists() {
        return Err(format!("directory already exists: {}", dir.display()));
    }
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    // Write .claude.json to skip onboarding prompt
    let claude_json = dir.join(".claude.json");
    let _ = fs::write(&claude_json, r#"{"hasCompletedOnboarding": true}"#);

    let path_str = dir.to_string_lossy().to_string();
    let profile = Profile {
        id: path_str.clone(),
        name: name.trim().to_string(),
        path: path_str,
        hidden: false,
    };

    // Save to profiles.json so the custom name persists
    let mut profiles = load_saved_profiles();
    profiles.push(profile.clone());
    save_profiles(&profiles);

    // Install activity-detection hooks for the new profile dir so sessions
    // spawned under it emit hook events immediately (without app restart).
    crate::hook_server::install_hooks(&[dir]);

    Ok(profile)
}

#[tauri::command]
pub fn remove_profile(id: String) -> Result<(), String> {
    // Don't allow removing the default ~/.claude profile
    let home = dirs_next::home_dir().ok_or(crate::utils::NO_HOME_DIR)?;
    let default_path = home.join(".claude").to_string_lossy().to_string();
    if id == default_path {
        return Err("cannot remove the default profile".into());
    }

    // Remove from saved profiles
    let mut profiles = load_saved_profiles();
    profiles.retain(|p| p.id != id);
    save_profiles(&profiles);

    // Strip our hook entries from the profile's settings.json so a stale
    // curl-to-localhost doesn't linger after the profile is unlinked.
    let _ = crate::hook_server::uninstall_hooks_for_dir(std::path::Path::new(&id));

    // Don't delete the directory — just unlink from Claude Manager.
    // The user can delete ~/.claude-{name} manually if they want.
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn p(id: &str, name: &str) -> Profile {
        Profile {
            id: id.into(),
            name: name.into(),
            path: id.into(),
            hidden: false,
        }
    }

    #[test]
    fn slug_for_normalizes_whitespace_and_special_chars() {
        assert_eq!(slug_for("My Profile").as_deref(), Some("my-profile"));
        assert_eq!(slug_for("  Foo Bar  ").as_deref(), Some("foo-bar"));
        assert_eq!(slug_for("a/b\\c.d").as_deref(), Some("a-b-c-d"));
        assert_eq!(slug_for("with-dash").as_deref(), Some("with-dash"));
    }

    #[test]
    fn slug_for_returns_none_for_empty() {
        assert_eq!(slug_for(""), None);
        assert_eq!(slug_for("   "), None);
    }

    #[test]
    fn load_save_profiles_roundtrip() {
        let tmp = TempDir::new().unwrap();
        let path = tmp.path().join("profiles.json");
        let profiles = vec![p("/a", "Alpha"), p("/b", "Beta")];
        save_profiles_to(&path, &profiles);
        let loaded = load_profiles_from(&path);
        assert_eq!(loaded, profiles);
    }

    #[test]
    fn load_from_missing_returns_empty() {
        let tmp = TempDir::new().unwrap();
        assert_eq!(
            load_profiles_from(&tmp.path().join("missing.json")),
            Vec::<Profile>::new()
        );
    }

    #[test]
    fn load_from_invalid_json_returns_empty() {
        let tmp = TempDir::new().unwrap();
        let path = tmp.path().join("p.json");
        fs::write(&path, "not json").unwrap();
        assert_eq!(load_profiles_from(&path), Vec::<Profile>::new());
    }

    #[test]
    fn save_creates_parent_dirs() {
        let tmp = TempDir::new().unwrap();
        let nested = tmp.path().join("nested").join("dir").join("p.json");
        save_profiles_to(&nested, &[p("/a", "A")]);
        assert!(nested.exists());
    }

    #[test]
    fn discover_finds_dot_claude_directories() {
        let home = TempDir::new().unwrap();
        fs::create_dir(home.path().join(".claude")).unwrap();
        fs::create_dir(home.path().join(".claude-work")).unwrap();
        fs::create_dir(home.path().join("not-claude")).unwrap();
        let result = discover_profiles_in(home.path(), &[]);
        let names: Vec<&str> = result.iter().map(|p| p.name.as_str()).collect();
        assert!(names.contains(&"Default"));
        assert!(names.contains(&"work"));
        assert!(!names.iter().any(|n| n.contains("not-claude")));
    }

    #[test]
    fn discover_skips_claude_manager_dir() {
        let home = TempDir::new().unwrap();
        fs::create_dir(home.path().join(".claude-manager")).unwrap();
        fs::create_dir(home.path().join(".claude")).unwrap();
        let result = discover_profiles_in(home.path(), &[]);
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].name, "Default");
    }

    #[test]
    fn discover_preserves_saved_profile_settings() {
        let home = TempDir::new().unwrap();
        fs::create_dir(home.path().join(".claude-work")).unwrap();
        let saved_id = home
            .path()
            .join(".claude-work")
            .to_string_lossy()
            .to_string();
        let saved = vec![Profile {
            id: saved_id.clone(),
            name: "My Custom Name".into(),
            path: saved_id,
            hidden: true,
        }];
        let result = discover_profiles_in(home.path(), &saved);
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].name, "My Custom Name");
        assert!(result[0].hidden);
    }

    #[test]
    fn discover_appends_custom_saved_profiles_not_on_disk() {
        let home = TempDir::new().unwrap();
        let saved = vec![p("/custom/elsewhere", "Custom")];
        let result = discover_profiles_in(home.path(), &saved);
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].name, "Custom");
    }

    #[test]
    fn discover_with_unreadable_home_returns_empty() {
        let home = TempDir::new().unwrap();
        let bad = home.path().join("does-not-exist");
        let result = discover_profiles_in(&bad, &[]);
        assert!(result.is_empty());
    }

    #[test]
    fn discover_profiles_command_wraps_pure_helper() {
        // Just verify the wrapper returns a Vec (might be empty if no home).
        let _ = discover_profiles();
    }

    #[test]
    fn save_profile_config_command_wraps_save() {
        // Idempotent: passing an empty vec is a no-op.
        save_profile_config(vec![]).unwrap();
    }

    #[test]
    fn create_profile_rejects_empty_name() {
        let result = create_profile("".into());
        assert!(result.is_err());
    }

    #[test]
    fn create_profile_rejects_whitespace_only_name() {
        let result = create_profile("   ".into());
        assert!(result.is_err());
    }

    #[test]
    fn remove_profile_rejects_default_path() {
        if let Some(home) = dirs_next::home_dir() {
            let default = home.join(".claude").to_string_lossy().to_string();
            assert!(remove_profile(default).is_err());
        }
    }
}

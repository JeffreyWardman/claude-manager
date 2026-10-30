use std::borrow::Cow;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use std::{fs, process};

use base64::Engine as _;
use portable_pty::{CommandBuilder, NativePtySystem, PtySize, PtySystem};
use tauri::{AppHandle, Emitter, State};

use crate::utils::is_pid_alive;

/// Env var keys that must not be forwarded from a profile's settings.json into the
/// Claude subprocess. `LD_*`/`DYLD_*` would allow code injection via shared libraries
/// if a malicious settings.json is dropped into a discovered profile directory.
fn env_key_allowed(key: &str) -> bool {
    !key.starts_with("LD_") && !key.starts_with("DYLD_")
}

/// PTY ids accept both UUID-form session ids (36 chars) and `new-{timestamp}`
/// temporary ids. Constrained to ascii-alphanumeric+`-` so that they're safe to
/// use as event-name suffixes and lock-file basenames.
fn is_valid_pty_id(id: &str) -> bool {
    !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

/// Read profile env vars from `<config_dir>/settings.json`, filtered to
/// alphanumeric/underscore keys that aren't `LD_*`/`DYLD_*`.
fn read_profile_env_vars(config_dir: Option<&str>) -> Vec<(String, String)> {
    let mut env_vars: Vec<(String, String)> = Vec::new();
    let Some(dir) = config_dir else {
        return env_vars;
    };
    let settings_path = Path::new(dir).join("settings.json");
    let Ok(content) = std::fs::read_to_string(&settings_path) else {
        return env_vars;
    };
    let Ok(settings) = serde_json::from_str::<serde_json::Value>(&content) else {
        return env_vars;
    };
    let Some(env) = settings.get("env").and_then(|e| e.as_object()) else {
        return env_vars;
    };
    for (key, val) in env {
        if let Some(v) = val.as_str() {
            if key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') && env_key_allowed(key) {
                env_vars.push((key.clone(), v.to_string()));
            }
        }
    }
    env_vars
}

/// Build the `CommandBuilder` for a plain-shell PTY (the "Terminal" tab).
#[cfg(target_os = "windows")]
fn build_shell_command(explicit_cmd: &str) -> CommandBuilder {
    let mut c = CommandBuilder::new("cmd.exe");
    c.args(["/C", explicit_cmd]);
    c
}

#[cfg(not(target_os = "windows"))]
fn build_shell_command(explicit_cmd: &str) -> CommandBuilder {
    let mut c = CommandBuilder::new(explicit_cmd);
    c.args(["-l"]);
    c
}

/// Construct the inline shell command string that wraps `claude` so the binary
/// is found via `$PATH`. `id` is validated to ascii-alphanumeric+`-` upstream,
/// but the single-quote wrapping is defense-in-depth.
fn claude_shell_cmd(id: &str, resume: bool, skip_permissions: bool) -> String {
    let skip = if skip_permissions {
        " --dangerously-skip-permissions"
    } else {
        ""
    };
    if resume {
        format!("claude --resume '{id}'{skip}")
    } else {
        format!("claude{skip}")
    }
}

/// Build the `CommandBuilder` for a Claude PTY. Wraps `claude` in a login
/// shell (or `cmd.exe /C` on Windows) so the binary is found via `$PATH`
/// regardless of how the app was launched. Applies profile env vars on top.
#[cfg(target_os = "windows")]
fn build_claude_command(
    id: &str,
    resume: bool,
    skip_permissions: bool,
    config_dir: Option<&str>,
) -> CommandBuilder {
    let claude_cmd = claude_shell_cmd(id, resume, skip_permissions);
    let mut cmd_builder = CommandBuilder::new("cmd.exe");
    cmd_builder.args(["/C", &claude_cmd]);
    for (key, val) in read_profile_env_vars(config_dir) {
        cmd_builder.env(key, val);
    }
    cmd_builder
}

#[cfg(not(target_os = "windows"))]
fn build_claude_command(
    id: &str,
    resume: bool,
    skip_permissions: bool,
    config_dir: Option<&str>,
) -> CommandBuilder {
    let claude_cmd = claude_shell_cmd(id, resume, skip_permissions);
    let shell = std::env::var("SHELL").unwrap_or_else(|_| String::from("/bin/sh"));
    let mut cmd_builder = CommandBuilder::new(&shell);
    cmd_builder.args(["-l", "-c", &claude_cmd]);
    if let Some(path) = crate::shell_env::login_path() {
        cmd_builder.env("PATH", path);
    }
    for (key, val) in read_profile_env_vars(config_dir) {
        cmd_builder.env(key, val);
    }
    cmd_builder
}

/// Expand a leading `~`, `~/`, or `~\` in `cwd` to the user's home directory.
/// Returns the input unchanged (as `Cow::Borrowed`) when no tilde prefix is
/// present — the common path, no allocation.
fn expand_tilde(cwd: &str) -> Cow<'_, str> {
    if !(cwd == "~" || cwd.starts_with("~/") || cwd.starts_with("~\\")) {
        return Cow::Borrowed(cwd);
    }
    match dirs_next::home_dir() {
        Some(h) => Cow::Owned(cwd.replacen('~', &h.to_string_lossy(), 1)),
        None => Cow::Borrowed(cwd),
    }
}

const MAX_BUF: usize = 512 * 1024; // 512 KB scrollback

fn locks_dir() -> Option<PathBuf> {
    crate::utils::manager_config_dir().map(|d| d.join("locks"))
}

fn lock_path(id: &str) -> Option<PathBuf> {
    locks_dir().map(|d| d.join(format!("{id}.lock")))
}

fn acquire_lock(id: &str) -> Result<(), String> {
    let path = lock_path(id).ok_or(crate::utils::NO_HOME_DIR)?;
    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(pid) = content.trim().parse::<u32>() {
            if pid != process::id() && is_pid_alive(pid) {
                return Err(format!("Session is locked by another instance (pid {pid})"));
            }
        }
    }
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    fs::write(&path, process::id().to_string()).map_err(|e| e.to_string())
}

fn release_lock(id: &str) {
    if let Some(path) = lock_path(id) {
        if let Ok(content) = fs::read_to_string(&path) {
            if content.trim().parse::<u32>().ok() == Some(process::id()) {
                let _ = fs::remove_file(&path);
            }
        }
    }
}

/// RAII guard that releases the PTY lock on drop unless disarmed. Used by
/// `pty_spawn` so a failed spawn between `acquire_lock` and the final
/// state-map insert doesn't leak a stale lockfile.
struct LockGuard {
    id: String,
    armed: bool,
}

impl LockGuard {
    fn new(id: String) -> Self {
        Self { id, armed: true }
    }
    fn disarm(mut self) {
        self.armed = false;
    }
}

impl Drop for LockGuard {
    fn drop(&mut self) {
        if self.armed {
            release_lock(&self.id);
        }
    }
}

struct PtyEntry {
    writer: Box<dyn Write + Send>,
    master: Box<dyn portable_pty::MasterPty + Send>,
    scrollback: Arc<Mutex<Vec<u8>>>,
    event_id: Arc<Mutex<String>>,
    skip_permissions: bool,
    /// Receiver that fires once the reader thread exits cleanly. `pty_kill`
    /// waits on it with a timeout — a misbehaving child that keeps the slave
    /// open (e.g. ignored SIGHUP) would otherwise block the IPC indefinitely.
    /// On timeout we abandon the thread; the `Arc::ptr_eq` guard in the reader
    /// prevents it from interfering with any subsequent entry under the same id.
    reader_done: Option<mpsc::Receiver<()>>,
}

/// Upper bound on how long `pty_kill` waits for the reader thread to exit.
const READER_JOIN_TIMEOUT: Duration = Duration::from_millis(500);

pub struct PtyState(Arc<Mutex<HashMap<String, PtyEntry>>>);

impl Default for PtyState {
    fn default() -> Self {
        PtyState(Arc::new(Mutex::new(HashMap::new())))
    }
}

impl PtyState {
    pub fn new() -> Self {
        Self::default()
    }
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn pty_spawn(
    id: String,
    cwd: String,
    rows: u16,
    cols: u16,
    resume: bool,
    cmd: Option<String>,
    skip_permissions: Option<bool>,
    config_dir: Option<String>,
    state: State<'_, PtyState>,
    app: AppHandle,
) -> Result<(), String> {
    if !is_valid_pty_id(&id) {
        return Err("Invalid session ID".to_string());
    }

    let cwd = expand_tilde(&cwd).into_owned();

    // Create the directory if it doesn't exist so users can spawn sessions in
    // new project folders without leaving the app first.
    if !Path::new(&cwd).exists() {
        std::fs::create_dir_all(&cwd).map_err(|e| format!("Failed to create {cwd}: {e}"))?;
    }

    // Lock this session so no other instance can resume it. The guard releases
    // the lockfile if any later `?` early-returns; we `disarm()` it once the
    // entry is successfully inserted into the state map.
    let is_claude_session = cmd.is_none();
    let lock_guard = if is_claude_session {
        acquire_lock(&id)?;
        Some(LockGuard::new(id.clone()))
    } else {
        None
    };

    // Kill any existing PTY with this id first. Mirror pty_kill's bounded
    // wait — without it, the prior reader thread keeps running while we
    // install a new entry and accumulates one leaked thread per replace.
    let prior_done = state
        .0
        .lock()
        .unwrap()
        .remove(&id)
        .and_then(|mut e| e.reader_done.take());
    if let Some(rx) = prior_done {
        let _ = rx.recv_timeout(READER_JOIN_TIMEOUT);
    }

    let pty_system = NativePtySystem::default();
    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())?;

    let (master, slave) = (pair.master, pair.slave);

    let mut cmd_builder = match cmd.as_deref() {
        Some(explicit_cmd) => build_shell_command(explicit_cmd),
        None => build_claude_command(
            &id,
            resume,
            skip_permissions.unwrap_or(false),
            config_dir.as_deref(),
        ),
    };
    cmd_builder.cwd(&cwd);
    cmd_builder.env("TERM", "xterm-256color");
    cmd_builder.env("COLORTERM", "truecolor");
    if let Some(ref dir) = config_dir {
        cmd_builder.env("CLAUDE_CONFIG_DIR", dir);
    }

    let mut child = slave
        .spawn_command(cmd_builder)
        .map_err(|e| e.to_string())?;
    drop(slave);

    std::thread::spawn(move || {
        let _ = child.wait();
    });

    let mut reader = master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = master.take_writer().map_err(|e| e.to_string())?;

    let scrollback: Arc<Mutex<Vec<u8>>> = Arc::new(Mutex::new(Vec::new()));
    let scrollback_writer = scrollback.clone();
    let event_id: Arc<Mutex<String>> = Arc::new(Mutex::new(id.clone()));
    let event_id_reader = event_id.clone();

    // Clones needed by the reader thread for cleanup on exit
    let state_map = state.0.clone();

    // Capture a weak reference to identify this specific spawn instance.
    // If pty_spawn is called again for the same id before this reader exits,
    // the new entry will have a different Arc, so we won't accidentally remove it.
    let scrollback_identity = scrollback.clone();

    let (done_tx, done_rx) = mpsc::channel::<()>();

    std::thread::spawn(move || {
        // `done_tx` is moved in; sending fires when the loop exits. If the
        // reader hangs forever (e.g. child ignores SIGHUP), the sender is
        // never dropped — `pty_kill`'s recv_timeout handles that.
        let mut buf = vec![0u8; 8192];
        let mut first_output = true;
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => {
                    // Only emit and remove if this reader still owns the entry —
                    // a replacement spawn for the same id installs a new Arc, and
                    // we must not signal exit for the live PTY.
                    let current_id = event_id_reader.lock().unwrap().clone();
                    let mut map = state_map.lock().unwrap();
                    let is_same = map
                        .get(&current_id)
                        .map(|e| Arc::ptr_eq(&e.scrollback, &scrollback_identity))
                        .unwrap_or(false);
                    if is_same {
                        map.remove(&current_id);
                        drop(map);
                        release_lock(&current_id);
                        let _ = app.emit(&format!("pty-exit-{}", current_id), ());
                        let _ = app.emit("sessions-changed", ());
                    }
                    let _ = done_tx.send(());
                    break;
                }
                Ok(n) => {
                    if first_output && is_claude_session {
                        first_output = false;
                        // Claude needs time to write its pid file.
                        // Emit at 1s and 3s to catch it reliably.
                        for delay in [1, 3] {
                            let app_handle = app.clone();
                            std::thread::spawn(move || {
                                std::thread::sleep(std::time::Duration::from_secs(delay));
                                let _ = app_handle.emit("sessions-changed", ());
                            });
                        }
                    }
                    {
                        let mut scrollback = scrollback_writer.lock().unwrap();
                        scrollback.extend_from_slice(&buf[..n]);
                        if scrollback.len() > MAX_BUF {
                            let excess = scrollback.len() - MAX_BUF;
                            scrollback.drain(..excess);
                        }
                    }
                    let current_id = event_id_reader.lock().unwrap().clone();
                    let encoded = base64::engine::general_purpose::STANDARD.encode(&buf[..n]);
                    let _ = app.emit(&format!("pty-data-{}", current_id), encoded);
                }
            }
        }
    });

    state.0.lock().unwrap().insert(
        id,
        PtyEntry {
            writer,
            master,
            scrollback,
            event_id,
            skip_permissions: skip_permissions.unwrap_or(false),
            reader_done: Some(done_rx),
        },
    );
    if let Some(g) = lock_guard {
        g.disarm();
    }
    Ok(())
}

#[tauri::command]
pub fn pty_skip_permissions(id: String, state: State<'_, PtyState>) -> Option<bool> {
    let map = state.0.lock().unwrap();
    map.get(&id).map(|e| e.skip_permissions)
}

/// Returns base64-encoded scrollback buffer if a PTY with this id exists, else null.
/// Used by the frontend to replay history when reattaching to a running PTY.
#[tauri::command]
pub fn pty_get_scrollback(id: String, state: State<'_, PtyState>) -> Option<String> {
    let map = state.0.lock().unwrap();
    map.get(&id).map(|e| {
        let sb = e.scrollback.lock().unwrap();
        base64::engine::general_purpose::STANDARD.encode(&*sb)
    })
}

#[tauri::command]
pub fn pty_write(id: String, data: Vec<u8>, state: State<'_, PtyState>) -> Result<(), String> {
    if !is_valid_pty_id(&id) {
        return Err("Invalid session ID".to_string());
    }
    let mut map = state.0.lock().unwrap();
    if let Some(e) = map.get_mut(&id) {
        e.writer.write_all(&data).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn pty_resize(
    id: String,
    rows: u16,
    cols: u16,
    state: State<'_, PtyState>,
) -> Result<(), String> {
    if !is_valid_pty_id(&id) {
        return Err("Invalid session ID".to_string());
    }
    let map = state.0.lock().unwrap();
    if let Some(e) = map.get(&id) {
        e.master
            .resize(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Re-key a PTY entry from one id to another. Used when a newly spawned session's
/// real id is discovered. Updates the event prefix so subsequent pty-data/pty-exit
/// events emit under the new id. Also transfers the lock file.
#[tauri::command]
pub fn pty_rekey(from: String, to: String, state: State<'_, PtyState>) -> Result<(), String> {
    // Both ids become event-name suffixes on `pty-data-{id}`; reject anything that
    // could collide with other event channels or contain control bytes.
    if !is_valid_pty_id(&from) || !is_valid_pty_id(&to) {
        return Err("Invalid session ID".to_string());
    }
    if from == to {
        return Ok(());
    }
    // Validate map invariants BEFORE touching the lockfile. If `to` is already
    // in the map, its lockfile is live (we own it, in this process); calling
    // acquire_lock then release_lock would silently delete that live lockfile
    // because release_lock's pid check passes for our own process — another
    // Claude Manager instance could then claim the session and resume it.
    {
        let map = state.0.lock().unwrap();
        if map.contains_key(&to) {
            return Err(format!("pty_rekey: target id {to} already in use"));
        }
        if !map.contains_key(&from) {
            return Err(format!("pty_rekey: no entry under id {from}"));
        }
    }
    acquire_lock(&to)?;
    let mut map = state.0.lock().unwrap();
    // Re-check under the lock: an in-process pty_spawn could have inserted `to`
    // while we did filesystem I/O above. If so, skip release_lock — the other
    // thread now owns the live `to` lockfile and deleting it would leak the
    // session to another Claude Manager instance.
    if map.contains_key(&to) {
        return Err(format!("pty_rekey: target id {to} already in use"));
    }
    let removed = map.remove(&from);
    let Some(entry) = removed else {
        // Re-check `to` under the SAME map lock before releasing. A concurrent
        // pty_spawn could insert `to` between our drop(map) and release_lock —
        // and since we share a pid, release_lock would happily delete their
        // live lockfile. Holding the map lock across the filesystem unlink is
        // cheap and closes the race deterministically.
        if !map.contains_key(&to) {
            release_lock(&to);
        }
        return Err(format!("pty_rekey: no entry under id {from}"));
    };
    *entry.event_id.lock().unwrap() = to.clone();
    map.insert(to, entry);
    drop(map);
    release_lock(&from);
    Ok(())
}

#[tauri::command]
pub fn pty_kill(id: String, state: State<'_, PtyState>, app: AppHandle) -> Result<(), String> {
    if !is_valid_pty_id(&id) {
        return Err("Invalid session ID".to_string());
    }
    // Remove the entry under the lock, then DROP the lock before waiting on
    // the reader's completion channel — the reader's own cleanup path needs
    // to take the state lock to check Arc::ptr_eq, and holding it here would
    // deadlock.
    let mut entry_opt = state.0.lock().unwrap().remove(&id);
    if let Some(entry) = entry_opt.as_mut() {
        let done_rx = entry.reader_done.take();
        // Drop the entry first — dropping `master` closes the kernel-side PTY
        // which causes the reader's `read()` to return EOF and exit cleanly.
        drop(entry_opt);
        if let Some(rx) = done_rx {
            // Bounded wait — a misbehaving child that keeps the slave open
            // (e.g. ignored SIGHUP) would otherwise hang the IPC indefinitely.
            // After the timeout we abandon the reader; the Arc::ptr_eq guard
            // prevents it from interfering with any subsequent entry.
            let _ = rx.recv_timeout(READER_JOIN_TIMEOUT);
        }
        // Only release_lock when we actually owned the entry. Otherwise a
        // concurrent `pty_spawn` for the same id that's mid-flight (lock
        // acquired, entry not yet inserted) would have its lockfile deleted
        // — release_lock's pid check passes because both invocations run as
        // the same process. After that, a second app instance could claim
        // the same session without seeing our lock.
        release_lock(&id);
        // Emit explicitly here — the orphan reader thread's exit is suppressed by
        // the Arc::ptr_eq guard, so without this the frontend never sees EXIT.
        // For the race case where the entry vanished before we got the mutex
        // (child exited naturally), the reader thread itself already emitted
        // pty-exit; emitting again would cause `handlePtyExit` to run twice,
        // with the second invocation removing the (now respawned) entry from
        // groups. Callers that need a "the kill completed" signal must drain
        // their bookkeeping in the IPC `.then()`, not via the exit event.
        let _ = app.emit(&format!("pty-exit-{id}"), ());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn env_key_filters_ld_and_dyld() {
        assert!(!env_key_allowed("LD_PRELOAD"));
        assert!(!env_key_allowed("LD_LIBRARY_PATH"));
        assert!(!env_key_allowed("DYLD_INSERT_LIBRARIES"));
        assert!(env_key_allowed("PATH"));
        assert!(env_key_allowed("ANTHROPIC_API_KEY"));
        assert!(env_key_allowed("HOME"));
    }

    #[test]
    fn pty_id_must_be_safe() {
        assert!(is_valid_pty_id("12345678-1234-1234-1234-123456789012"));
        assert!(is_valid_pty_id("new-123456789"));
        assert!(!is_valid_pty_id(""));
        assert!(!is_valid_pty_id("foo/bar"));
        assert!(!is_valid_pty_id("foo bar"));
        assert!(!is_valid_pty_id("../etc"));
        assert!(!is_valid_pty_id("with.dot"));
    }
}

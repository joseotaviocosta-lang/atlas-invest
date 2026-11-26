//! APP-23D-R3B-R3-HV02 — client-side preview trace sink.
//!
//! The renderer emits short, sanitised, non-sensitive trace lines; this module
//! appends them to `%LOCALAPPDATA%\Atlas\client-trace.log` with bounded
//! rotation (`client-trace.log` → `client-trace.log.1`).
//!
//! Observability only: no financial logic, no ledger access, no network.

use std::fs::OpenOptions;
use std::io::Write;
use std::time::{SystemTime, UNIX_EPOCH};

/// Rotate before the file grows beyond this size (single previous file kept).
const MAX_LOG_BYTES: u64 = 1_048_576;
/// Hard cap per line so a malformed caller cannot bloat or corrupt the log.
const MAX_LINE_CHARS: usize = 4096;

fn trace_path() -> std::path::PathBuf {
    crate::bootstrap_config::atlas_data_dir().join("client-trace.log")
}

/// Collapse CR/LF (one event per line, no forged entries) and bound length.
fn sanitize(line: &str) -> String {
    let single_line: String = line
        .chars()
        .map(|c| if c == '\n' || c == '\r' { ' ' } else { c })
        .collect();
    single_line.chars().take(MAX_LINE_CHARS).collect()
}

/// Append one trace line. Never fails the caller's flow: callers log and move on.
pub fn append(line: &str) -> Result<(), String> {
    let path = trace_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    if let Ok(meta) = std::fs::metadata(&path) {
        if meta.len() >= MAX_LOG_BYTES {
            let _ = std::fs::rename(&path, path.with_extension("log.1"));
        }
    }
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|e| e.to_string())?;
    writeln!(file, "{}", sanitize(line)).map_err(|e| e.to_string())?;
    file.flush().map_err(|e| e.to_string())?;
    Ok(())
}

/// Emitted once by the Tauri shell so a session is identifiable even if the
/// renderer never loads.
pub fn session_marker() -> Result<(), String> {
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    append(&format!(
        "ts={} event=CLIENT_TRACE_SESSION_STARTED buildId={} appVersion={} source=tauri-shell",
        ts,
        env!("ATLAS_BUILD_ID"),
        env!("ATLAS_TAURI_VERSION")
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_flattens_newlines_and_bounds_length() {
        assert_eq!(sanitize("a\nb\r\nc"), "a b  c");
        let long = "x".repeat(MAX_LINE_CHARS + 100);
        assert_eq!(sanitize(&long).chars().count(), MAX_LINE_CHARS);
        // Multi-byte characters must not panic and must stay bounded.
        let unicode = "á".repeat(MAX_LINE_CHARS + 10);
        assert_eq!(sanitize(&unicode).chars().count(), MAX_LINE_CHARS);
    }
}

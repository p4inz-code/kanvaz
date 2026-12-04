//! Checks that keep setup from harming a computer.
//!
//! The rules (what counts as enough space, what counts as "inside this folder", when to say
//! "still working") are plain functions, tested on any machine. The Windows calls that feed
//! them are thin and live in `win`.
//!
//! What setup promises, and where each promise is kept:
//! - It never writes before it knows there is room (`check_space`).
//! - It never replaces files a running Kanvaz is using (`app_running_in`).
//! - It only ever runs an installer whose hash it has just checked, held open so it cannot be
//!   swapped (`payload::extract_locked`).
//! - It only deletes a folder it created itself, never an existing install (`app.rs`).
//! - It leaves no temp files behind, even after a crash (`stale_work_dirs`).
//! - It never calls a slow install a failed one (`stall_label`).

use std::fs;
use std::io::Write;
use std::path::Path;

const MB: u64 = 1_048_576;

/// "C:" for "c:\Program Files\x", upper-cased. Empty when the path has no drive letter.
pub fn drive_of(path: &str) -> String {
    let b = path.as_bytes();
    if b.len() >= 2 && b[0].is_ascii_alphabetic() && b[1] == b':' {
        format!("{}:", (b[0] as char).to_ascii_uppercase())
    } else {
        String::new()
    }
}

/// What the install needs on the target drive: the installed size, a tenth more for the
/// uninstaller and the system's own overhead, and 64 MB of room to spare.
pub fn required_bytes(installed: u64) -> u64 {
    installed + installed / 10 + 64 * MB
}

#[derive(Debug, PartialEq)]
pub struct SpaceError {
    pub drive: String,
    pub need: u64,
    pub have: u64,
}

impl SpaceError {
    pub fn message(&self) -> String {
        format!(
            "Not enough free space on {}. Kanvaz needs about {} MB and there is {} MB free. Free up some space, or choose another drive.",
            self.drive,
            (self.need + MB - 1) / MB,
            self.have / MB
        )
    }
}

/// `target_free` and `temp_free` are the free bytes on the install drive and the temp drive.
/// When they are the same drive the unpacked installer and the install share the space.
pub fn check_space(target_drive: &str, target_free: u64, temp_drive: &str, temp_free: u64, installed: u64, payload: u64) -> Result<(), SpaceError> {
    let need_target = required_bytes(installed);
    if target_drive.eq_ignore_ascii_case(temp_drive) {
        let need = need_target + payload;
        if target_free < need {
            return Err(SpaceError { drive: target_drive.to_string(), need, have: target_free });
        }
        return Ok(());
    }
    if target_free < need_target {
        return Err(SpaceError { drive: target_drive.to_string(), need: need_target, have: target_free });
    }
    let need_temp = payload + 16 * MB;
    if temp_free < need_temp {
        return Err(SpaceError { drive: temp_drive.to_string(), need: need_temp, have: temp_free });
    }
    Ok(())
}

fn norm(p: &str) -> String {
    p.replace('/', "\\").trim_end_matches('\\').to_ascii_lowercase()
}

/// Is `child` inside `parent`? Case-insensitive, whole folder names only, so
/// `C:\Apps\Kanvaz2\k.exe` is not inside `C:\Apps\Kanvaz`.
pub fn path_is_inside(child: &str, parent: &str) -> bool {
    let (c, p) = (norm(child), norm(parent));
    if p.is_empty() || c.len() <= p.len() {
        return false;
    }
    c.starts_with(&p) && c.as_bytes()[p.len()] == b'\\'
}

/// Says "still working" when nothing has changed for a while. Never a failure: a slow disk or
/// a virus scanner can make an install pause for minutes.
pub fn stall_label(ms_since_change: u64) -> Option<&'static str> {
    if ms_since_change >= 90_000 {
        Some("Still working. This is taking longer than usual, and that is fine.")
    } else {
        None
    }
}

/// Names of setup work folders that are safe to remove: ours, by name, and old enough that no
/// running setup can still be using them. `entries` is (folder name, age in seconds).
pub fn stale_work_dirs(entries: &[(String, u64)]) -> Vec<String> {
    entries
        .iter()
        .filter(|(n, age)| n.starts_with("kanvaz-setup-") && *age >= 24 * 3600)
        .map(|(n, _)| n.clone())
        .collect()
}

/// One line per event, to a small text file. No personal data beyond folder paths, nothing
/// sent anywhere. Over 256 KB it starts again, so it can never grow without limit.
pub fn log_line(path: &Path, msg: &str) {
    if let Some(dir) = path.parent() {
        let _ = fs::create_dir_all(dir);
    }
    if let Ok(md) = fs::metadata(path) {
        if md.len() > 256 * 1024 {
            let _ = fs::remove_file(path);
        }
    }
    if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(path) {
        let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        let _ = writeln!(f, "{} {}", secs, msg.replace('\n', " "));
    }
}

#[cfg(windows)]
pub mod win {
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;
    use windows_sys::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS};
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    use windows_sys::Win32::System::ProcessStatus::K32EnumProcesses;
    use windows_sys::Win32::System::Threading::{CreateMutexW, OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION};

    fn wide(s: &std::ffi::OsStr) -> Vec<u16> {
        s.encode_wide().chain(std::iter::once(0)).collect()
    }

    /// Free bytes for the person on the drive that holds `path` (or its nearest existing parent).
    pub fn free_space(path: &Path) -> Option<u64> {
        let mut p = path.to_path_buf();
        while !p.exists() {
            if !p.pop() {
                return None;
            }
        }
        let w = wide(p.as_os_str());
        let mut free: u64 = 0;
        let ok = unsafe { GetDiskFreeSpaceExW(w.as_ptr(), &mut free, std::ptr::null_mut(), std::ptr::null_mut()) };
        if ok != 0 {
            Some(free)
        } else {
            None
        }
    }

    /// Is any running program's file inside `folder`? Used to refuse replacing a running Kanvaz.
    pub fn app_running_in(folder: &str) -> bool {
        let mut pids = vec![0u32; 4096];
        let mut needed: u32 = 0;
        let ok = unsafe { K32EnumProcesses(pids.as_mut_ptr(), (pids.len() * 4) as u32, &mut needed) };
        if ok == 0 {
            return false;
        }
        let count = (needed as usize / 4).min(pids.len());
        for &pid in &pids[..count] {
            if pid == 0 {
                continue;
            }
            unsafe {
                let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
                if h.is_null() {
                    continue;
                }
                let mut buf = vec![0u16; 1024];
                let mut len = buf.len() as u32;
                let got = QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut len);
                CloseHandle(h);
                if got != 0 {
                    let image = String::from_utf16_lossy(&buf[..len as usize]);
                    if super::path_is_inside(&image, folder) {
                        return true;
                    }
                }
            }
        }
        false
    }

    /// Held for as long as this setup window is open. A second setup finds the name taken.
    pub struct SingleInstance(*mut core::ffi::c_void);
    impl Drop for SingleInstance {
        fn drop(&mut self) {
            unsafe {
                CloseHandle(self.0 as _);
            }
        }
    }

    pub fn single_instance() -> Option<SingleInstance> {
        let name = wide(std::ffi::OsStr::new("Local\\KanvazSetupWindow"));
        unsafe {
            let h = CreateMutexW(std::ptr::null(), 0, name.as_ptr());
            if h.is_null() {
                return Some(SingleInstance(std::ptr::null_mut()));
            }
            if GetLastError() == ERROR_ALREADY_EXISTS {
                CloseHandle(h);
                return None;
            }
            Some(SingleInstance(h as _))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn drives_are_read_from_paths() {
        assert_eq!(drive_of("c:\\Program Files\\x"), "C:");
        assert_eq!(drive_of("D:/Apps"), "D:");
        assert_eq!(drive_of("\\\\server\\share"), "");
        assert_eq!(drive_of("relative"), "");
    }

    #[test]
    fn space_needed_grows_with_the_install() {
        assert_eq!(required_bytes(0), 64 * MB);
        assert_eq!(required_bytes(1000 * MB), 1000 * MB + 100 * MB + 64 * MB);
    }

    #[test]
    fn same_drive_shares_one_budget() {
        let installed = 400 * MB;
        let payload = 130 * MB;
        let need = required_bytes(installed) + payload;
        assert!(check_space("C:", need, "c:", need, installed, payload).is_ok());
        let e = check_space("C:", need - 1, "C:", need - 1, installed, payload).unwrap_err();
        assert_eq!(e.drive, "C:");
        assert_eq!(e.need, need);
        assert!(e.message().contains("Not enough free space on C:"));
        assert!(e.message().contains("MB free"));
    }

    #[test]
    fn two_drives_are_checked_separately() {
        let (installed, payload) = (400 * MB, 130 * MB);
        assert!(check_space("D:", required_bytes(installed), "C:", payload + 16 * MB, installed, payload).is_ok());
        let e = check_space("D:", required_bytes(installed) - 1, "C:", GB(10), installed, payload).unwrap_err();
        assert_eq!(e.drive, "D:");
        let e = check_space("D:", GB(10), "C:", payload, installed, payload).unwrap_err();
        assert_eq!(e.drive, "C:", "the temp drive needs room for the unpacked installer");
    }

    #[allow(non_snake_case)]
    fn GB(n: u64) -> u64 {
        n * 1024 * MB
    }

    #[test]
    fn inside_means_whole_folder_names() {
        assert!(path_is_inside("C:\\Apps\\Kanvaz\\Kanvaz.exe", "C:\\Apps\\Kanvaz"));
        assert!(path_is_inside("c:/apps/kanvaz/resources/app.exe", "C:\\Apps\\Kanvaz\\"));
        assert!(!path_is_inside("C:\\Apps\\Kanvaz2\\Kanvaz.exe", "C:\\Apps\\Kanvaz"), "a longer folder name is not inside");
        assert!(!path_is_inside("C:\\Apps\\Kanvaz", "C:\\Apps\\Kanvaz"), "the folder is not inside itself");
        assert!(!path_is_inside("C:\\Other\\Kanvaz.exe", "C:\\Apps\\Kanvaz"));
        assert!(!path_is_inside("C:\\x", ""));
    }

    #[test]
    fn a_slow_install_is_never_called_failed() {
        assert_eq!(stall_label(0), None);
        assert_eq!(stall_label(89_999), None);
        assert!(stall_label(90_000).unwrap().contains("Still working"));
        assert!(!stall_label(600_000).unwrap().to_lowercase().contains("fail"));
    }

    #[test]
    fn only_our_old_work_folders_are_stale() {
        let day = 24 * 3600;
        let entries = vec![
            ("kanvaz-setup-123-1".to_string(), day + 5),
            ("kanvaz-setup-456-2".to_string(), 60),
            ("kanvaz-setup-old".to_string(), day * 9),
            ("something-else".to_string(), day * 99),
            ("Kanvaz-setup-x".to_string(), day * 99),
            ("kanvaz-setup".to_string(), day * 99),
        ];
        assert_eq!(stale_work_dirs(&entries), vec!["kanvaz-setup-123-1".to_string(), "kanvaz-setup-old".to_string()]);
    }

    #[test]
    fn the_log_is_small_and_restarts() {
        let d = tempdir().unwrap();
        let p = d.path().join("Kanvaz").join("setup-log.txt");
        log_line(&p, "start\nwith a newline");
        log_line(&p, "second");
        let text = std::fs::read_to_string(&p).unwrap();
        assert_eq!(text.lines().count(), 2, "newlines inside a message do not split it");
        assert!(text.contains("start with a newline"));
        std::fs::write(&p, vec![b'x'; 300 * 1024]).unwrap();
        log_line(&p, "after the cap");
        let t = std::fs::read_to_string(&p).unwrap();
        assert!(t.len() < 1024, "an oversized log starts again");
        assert!(t.contains("after the cap"));
    }
}

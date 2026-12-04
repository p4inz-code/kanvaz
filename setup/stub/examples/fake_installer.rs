//! A stand-in for the NSIS installer, used only by tests (never shipped). Like NSIS it takes
//! EVERYTHING after "/D=" on the raw command line as the install folder, so paths with spaces
//! and non-English letters are tested the way the real installer would see them. It writes
//! files into that folder slowly, records what it was given, copies itself to Kanvaz.exe, and
//! can be told to fail. It touches nothing outside the folder: no registry, no shortcuts.
//!
//! Run with no /D= (as the fake Kanvaz.exe), it only drops "app-started.txt" next to itself.
//!   KZ_FAKE_FILES (default 24)   KZ_FAKE_DELAY_MS (120)   KZ_FAKE_EXIT (0)   KZ_FAKE_FAIL_AFTER (none)

use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::time::Duration;

#[cfg(windows)]
fn raw_command_line() -> String {
    use windows_sys::Win32::System::Environment::GetCommandLineW;
    unsafe {
        let p = GetCommandLineW();
        let mut len = 0usize;
        while *p.add(len) != 0 {
            len += 1;
        }
        String::from_utf16_lossy(std::slice::from_raw_parts(p, len))
    }
}

#[cfg(not(windows))]
fn raw_command_line() -> String {
    std::env::args().collect::<Vec<_>>().join(" ")
}

fn env_num<T: std::str::FromStr>(name: &str, default: T) -> T {
    std::env::var(name).ok().and_then(|v| v.parse().ok()).unwrap_or(default)
}

fn main() {
    let raw = raw_command_line();
    let lower = raw.to_ascii_lowercase();
    let at = match lower.find("/d=") {
        Some(i) => i,
        None => {
            // Started as the installed app: leave a marker so a test can see it ran.
            if let Ok(me) = std::env::current_exe() {
                if let Some(dir) = me.parent() {
                    let _ = fs::write(dir.join("app-started.txt"), "started\n");
                }
            }
            return;
        }
    };
    let before = raw[..at].trim().to_string();
    let folder = PathBuf::from(raw[at + 3..].trim());
    fs::create_dir_all(&folder).expect("create folder");
    fs::write(folder.join("fake-installer-args.txt"), format!("{}\n{}\n", before, folder.display())).expect("write log");
    if let Ok(me) = std::env::current_exe() {
        let _ = fs::copy(me, folder.join("Kanvaz.exe"));
    }

    let files: u32 = env_num("KZ_FAKE_FILES", 24);
    let delay: u64 = env_num("KZ_FAKE_DELAY_MS", 120);
    let fail_after: Option<u32> = std::env::var("KZ_FAKE_FAIL_AFTER").ok().and_then(|v| v.parse().ok());
    let exit: i32 = env_num("KZ_FAKE_EXIT", 0);
    let chunk = vec![7u8; 512 * 1024];
    for i in 0..files {
        let mut f = fs::File::create(folder.join(format!("file-{:03}.bin", i))).expect("create file");
        f.write_all(&chunk).expect("write file");
        std::thread::sleep(Duration::from_millis(delay));
        if fail_after == Some(i) {
            std::process::exit(if exit == 0 { 2 } else { exit });
        }
    }
    std::process::exit(exit);
}

//! A stand-in for the NSIS installer, used only by tests. It reads the same arguments the
//! real one does, writes files into the /D= folder slowly, records what it was given, and
//! can be told to fail (KZ_FAKE_EXIT=2) or to be slow (KZ_FAKE_FILES, KZ_FAKE_DELAY_MS).
//! It touches nothing outside the folder it is given: no registry, no shortcuts.

use std::fs;
use std::io::Write;
use std::path::PathBuf;
use std::time::Duration;

fn main() {
    let cmdline: String = std::env::args().skip(1).collect::<Vec<_>>().join(" ");
    let raw = std::env::var("KZ_FAKE_RAW_ARGS").unwrap_or_default();
    // NSIS gets /D= as the raw tail of the command line; here it arrives as one argument.
    let folder = std::env::args().skip(1).find_map(|a| a.strip_prefix("/D=").map(|s| s.to_string()));
    let folder = match folder {
        Some(f) => PathBuf::from(f),
        None => std::process::exit(2),
    };
    fs::create_dir_all(&folder).expect("create folder");
    let log = folder.join("fake-installer-args.txt");
    fs::write(&log, format!("{}\n{}\n", cmdline, raw)).expect("write log");

    let files: u32 = std::env::var("KZ_FAKE_FILES").ok().and_then(|v| v.parse().ok()).unwrap_or(24);
    let delay: u64 = std::env::var("KZ_FAKE_DELAY_MS").ok().and_then(|v| v.parse().ok()).unwrap_or(120);
    let chunk = vec![7u8; 512 * 1024];
    let fail_at: Option<u32> = std::env::var("KZ_FAKE_FAIL_AFTER").ok().and_then(|v| v.parse().ok());
    for i in 0..files {
        let mut f = fs::File::create(folder.join(format!("file-{:03}.bin", i))).expect("create file");
        f.write_all(&chunk).expect("write file");
        std::thread::sleep(Duration::from_millis(delay));
        if fail_at == Some(i) {
            std::process::exit(std::env::var("KZ_FAKE_EXIT").ok().and_then(|v| v.parse().ok()).unwrap_or(2));
        }
    }
    std::process::exit(std::env::var("KZ_FAKE_EXIT").ok().and_then(|v| v.parse().ok()).unwrap_or(0));
}

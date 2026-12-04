//! Progress for a silent NSIS run.
//!
//! A silent installer reports nothing, so progress is measured: the stub knows how many
//! bytes the app takes once installed (written into the footer at build time) and watches
//! the install folder grow. That is a real number. The last 3 percent (shortcuts, registry,
//! the uninstall entry) happen in a moment and are not measurable, so the bar is held at
//! 97 percent until the installer exits, and the window then shows 100. It never invents
//! a number and never goes backwards.

use std::collections::VecDeque;
use std::fs;
use std::path::Path;

pub const HOLD: f64 = 0.97;
const MB: f64 = 1_048_576.0;

#[derive(Debug, Clone, PartialEq)]
pub struct Progress {
    pub fraction: f64,
    pub label: String,
    pub detail: String,
    pub eta: String,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Kind {
    Install,
    Uninstall,
}

pub struct Tracker {
    kind: Kind,
    /// Install: bytes the finished install takes. Uninstall: bytes there were at the start.
    total: u64,
    open_with: bool,
    last: f64,
    samples: VecDeque<(u64, u64)>,
}

impl Tracker {
    pub fn install(expected_bytes: u64, open_with: bool) -> Tracker {
        Tracker { kind: Kind::Install, total: expected_bytes.max(1), open_with, last: 0.0, samples: VecDeque::new() }
    }

    pub fn uninstall(initial_bytes: u64) -> Tracker {
        Tracker { kind: Kind::Uninstall, total: initial_bytes.max(1), open_with: false, last: 0.0, samples: VecDeque::new() }
    }

    /// `bytes_now`: current size of the install folder. `elapsed_ms`: time since the run began.
    pub fn update(&mut self, bytes_now: u64, elapsed_ms: u64) -> Progress {
        let raw = match self.kind {
            Kind::Install => (bytes_now as f64 / self.total as f64).clamp(0.0, 1.0),
            Kind::Uninstall => (1.0 - bytes_now as f64 / self.total as f64).clamp(0.0, 1.0),
        };
        let f = (raw * HOLD).min(HOLD).max(self.last);
        self.last = f;

        self.samples.push_back((elapsed_ms, bytes_now));
        while self.samples.len() > 2 && elapsed_ms.saturating_sub(self.samples[0].0) > 6000 {
            self.samples.pop_front();
        }

        let label = match self.kind {
            Kind::Install => {
                if f < 0.90 {
                    "Copying files"
                } else if f < 0.94 {
                    "Adding shortcuts"
                } else if f < 0.965 && self.open_with {
                    "Registering \"Open with\""
                } else {
                    "Finishing up"
                }
            }
            Kind::Uninstall => {
                if f < 0.85 {
                    "Removing app files"
                } else if f < 0.90 {
                    "Removing shortcuts"
                } else if f < 0.95 {
                    "Cleaning registry keys"
                } else {
                    "Clearing caches and temp"
                }
            }
        };

        let detail = match self.kind {
            Kind::Install => format!("{} of {} MB", (bytes_now.min(self.total) as f64 / MB).round(), (self.total as f64 / MB).round()),
            Kind::Uninstall => format!("{} MB freed", ((self.total.saturating_sub(bytes_now)) as f64 / MB).round()),
        };

        Progress { fraction: f, label: label.to_string(), detail, eta: self.eta(raw, bytes_now) }
    }

    fn eta(&self, raw: f64, bytes_now: u64) -> String {
        if self.samples.len() < 2 || raw >= 0.9 {
            return String::new();
        }
        let (t0, b0) = self.samples[0];
        let (t1, b1) = *self.samples.back().unwrap();
        if t1 < 3000 || t1 <= t0 {
            return String::new();
        }
        let moved = match self.kind {
            Kind::Install => b1.saturating_sub(b0),
            Kind::Uninstall => b0.saturating_sub(b1),
        } as f64;
        if moved <= 0.0 {
            return String::new();
        }
        let rate = moved / ((t1 - t0) as f64 / 1000.0);
        let remaining = match self.kind {
            Kind::Install => self.total.saturating_sub(bytes_now),
            Kind::Uninstall => bytes_now,
        } as f64;
        let secs = (remaining / rate).ceil() as u64;
        if secs >= 90 {
            format!("About {} minutes left", (secs as f64 / 60.0).round() as u64)
        } else {
            format!("About {} {} left", secs.max(1), if secs <= 1 { "second" } else { "seconds" })
        }
    }

    /// The window's last report, when the installer has exited successfully.
    pub fn finished(&self) -> Progress {
        Progress {
            fraction: 1.0,
            label: match self.kind {
                Kind::Install => "Done".into(),
                Kind::Uninstall => "Done".into(),
            },
            detail: String::new(),
            eta: String::new(),
        }
    }
}

/// Total size of the files under `path`. Unreadable entries are skipped and links are not
/// followed, so a strange folder can never make this loop or fail.
pub fn dir_size(path: &Path) -> u64 {
    let mut total = 0u64;
    let mut stack = vec![path.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let rd = match fs::read_dir(&dir) {
            Ok(r) => r,
            Err(_) => continue,
        };
        for entry in rd.flatten() {
            let md = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            let ft = entry.file_type();
            if let Ok(t) = ft {
                if t.is_symlink() {
                    continue;
                }
                if t.is_dir() {
                    stack.push(entry.path());
                } else {
                    total += md.len();
                }
            }
        }
    }
    total
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    const GB: u64 = 1024 * 1024 * 1024;

    #[test]
    fn install_progress_rises_and_is_held_below_100() {
        let mut t = Tracker::install(GB, true);
        let a = t.update(0, 0);
        assert_eq!(a.fraction, 0.0);
        assert_eq!(a.label, "Copying files");
        let b = t.update(GB / 2, 4000);
        assert!((b.fraction - 0.485).abs() < 1e-9, "{}", b.fraction);
        let c = t.update(GB, 9000);
        assert_eq!(c.fraction, HOLD, "all files copied is still 97 percent until the installer exits");
        assert_eq!(c.label, "Finishing up");
        let d = t.update(GB * 2, 9500);
        assert_eq!(d.fraction, HOLD, "never above the hold, even if the folder is bigger than expected");
        assert_eq!(t.finished().fraction, 1.0);
        assert_eq!(t.finished().label, "Done");
    }

    #[test]
    fn progress_never_goes_backwards() {
        let mut t = Tracker::install(1000, false);
        let mut last = 0.0;
        for (i, b) in [0u64, 300, 600, 400, 650, 100, 900, 800].iter().enumerate() {
            let p = t.update(*b, (i as u64) * 1000);
            assert!(p.fraction >= last, "{} then {}", last, p.fraction);
            last = p.fraction;
        }
    }

    #[test]
    fn install_labels_follow_the_bar() {
        let mut t = Tracker::install(1000, true);
        assert_eq!(t.update(500, 1000).label, "Copying files");
        assert_eq!(t.update(940, 2000).label, "Adding shortcuts"); // 0.9118
        assert_eq!(t.update(975, 3000).label, "Registering \"Open with\""); // 0.9458
        assert_eq!(t.update(1000, 4000).label, "Finishing up");
        let mut plain = Tracker::install(1000, false);
        assert_eq!(plain.update(985, 1000).label, "Finishing up", "no Open with step when it is off");
    }

    #[test]
    fn detail_is_real_megabytes() {
        let mut t = Tracker::install(300 * 1_048_576, false);
        assert_eq!(t.update(100 * 1_048_576, 1000).detail, "100 of 300 MB");
        assert_eq!(t.update(500 * 1_048_576, 2000).detail, "300 of 300 MB", "never shows more than the total");
    }

    #[test]
    fn eta_appears_only_when_it_means_something() {
        let mut t = Tracker::install(1000 * 1_048_576, false);
        assert_eq!(t.update(10 * 1_048_576, 500).eta, "", "too early");
        assert_eq!(t.update(100 * 1_048_576, 2000).eta, "", "under three seconds of data");
        let p = t.update(200 * 1_048_576, 5000);
        assert!(p.eta.starts_with("About "), "{}", p.eta);
        assert!(p.eta.ends_with("left"));
        let late = t.update(950 * 1_048_576, 12000);
        assert_eq!(late.eta, "", "no estimate in the last stretch");
        let mut stuck = Tracker::install(1000, false);
        stuck.update(100, 1000);
        assert_eq!(stuck.update(100, 8000).eta, "", "no movement, no guess");
    }

    #[test]
    fn uninstall_counts_down_and_never_hits_100_by_itself() {
        let mut t = Tracker::uninstall(1000);
        assert_eq!(t.update(1000, 0).fraction, 0.0);
        assert_eq!(t.update(1000, 0).label, "Removing app files");
        let half = t.update(500, 3000);
        assert!((half.fraction - 0.485).abs() < 1e-9);
        assert_eq!(half.detail, "0 MB freed");
        let end = t.update(0, 6000);
        assert_eq!(end.fraction, HOLD);
        assert_eq!(end.label, "Clearing caches and temp");
        assert_eq!(t.finished().fraction, 1.0);
        let mut big = Tracker::uninstall(200 * 1_048_576);
        assert_eq!(big.update(100 * 1_048_576, 1000).detail, "100 MB freed");
    }

    #[test]
    fn zero_sizes_do_not_divide_by_zero() {
        let mut t = Tracker::install(0, false);
        assert!(t.update(0, 0).fraction.is_finite());
        let mut u = Tracker::uninstall(0);
        assert!(u.update(0, 0).fraction.is_finite());
    }

    #[test]
    fn dir_size_adds_up_nested_files_and_survives_a_missing_folder() {
        let d = tempdir().unwrap();
        fs::write(d.path().join("a.bin"), vec![0u8; 1000]).unwrap();
        fs::create_dir_all(d.path().join("x").join("y")).unwrap();
        fs::write(d.path().join("x").join("b.bin"), vec![0u8; 500]).unwrap();
        fs::write(d.path().join("x").join("y").join("c.bin"), vec![0u8; 250]).unwrap();
        assert_eq!(dir_size(d.path()), 1750);
        assert_eq!(dir_size(&d.path().join("nope")), 0);
    }
}

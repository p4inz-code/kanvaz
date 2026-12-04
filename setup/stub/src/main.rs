//! kanvaz-setup: the Kanvaz setup program.
//!
//! No arguments: show the designed setup window. `/S` (any case): a silent run for the
//! app's updater, no window, handed straight to the attached installer.
//! `--pack`: used by the build to attach the installer to this program.

#![cfg_attr(all(windows, feature = "gui", not(debug_assertions)), windows_subsystem = "windows")]

#[cfg(feature = "gui")]
mod app;

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match kanvaz_setup::args::parse_cli(&args) {
        Ok(kanvaz_setup::args::Cli::Version) => println!("kanvaz-setup {}", kanvaz_setup::VERSION),
        Ok(kanvaz_setup::args::Cli::Verify) => {
            let exe = std::env::current_exe().unwrap_or_default();
            let tmp = std::env::temp_dir().join(format!("kanvaz-verify-{}.bin", std::process::id()));
            let r = kanvaz_setup::payload::extract(&exe, &tmp);
            let _ = std::fs::remove_file(&tmp);
            match r {
                Ok(f) => println!("ok: installer intact, {} bytes, installs to {} bytes", f.payload_len, f.installed_bytes),
                Err(e) => {
                    eprintln!("not ok: {:?}", e);
                    std::process::exit(1);
                }
            }
        }
        Ok(kanvaz_setup::args::Cli::Pack { stub, installer, out, installed_bytes }) => {
            match kanvaz_setup::payload::pack(stub.as_ref(), installer.as_ref(), out.as_ref(), installed_bytes) {
                Ok(f) => println!("packed {} bytes, installed size {} bytes", f.payload_len, f.installed_bytes),
                Err(e) => {
                    eprintln!("pack failed: {:?}", e);
                    std::process::exit(1);
                }
            }
        }
        Ok(cli) => {
            #[cfg(feature = "gui")]
            std::process::exit(app::run(cli));
            #[cfg(not(feature = "gui"))]
            {
                let _ = cli;
                eprintln!("this build has no window");
                std::process::exit(2);
            }
        }
        Err(msg) => {
            eprintln!("{}", msg);
            std::process::exit(2);
        }
    }
}

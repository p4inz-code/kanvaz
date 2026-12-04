//! The silent NSIS command line, the install folder rules, the stub's own command line,
//! and what an installer exit code means.
//!
//! Two NSIS facts shape this file:
//! - `/D=path` must be the LAST argument and must NOT be quoted, even with spaces in it.
//!   So it is returned separately and the caller passes it as a raw argument.
//! - `/DESKTOP=`, `/STARTMENU=`, `/ASSOC=` and `/QUIET=` are read by `build/installer.nsh`.

use serde::Deserialize;

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallOptions {
    pub per_user: bool,
    pub folder: String,
    pub start_menu: bool,
    pub desktop: bool,
    pub open_with: bool,
    pub quiet_updates: bool,
}

#[derive(Debug, PartialEq)]
pub enum FolderError {
    Empty,
    NotAbsolute,
    Unc,
    DriveRoot,
    TooLong,
    BadChar(char),
    Reserved(String),
    SystemFolder,
}

impl FolderError {
    /// Plain words for the window.
    pub fn message(&self) -> String {
        match self {
            FolderError::Empty => "Choose a folder to install into.".into(),
            FolderError::NotAbsolute => "Use a full folder path that starts with a drive letter, like C:\\.".into(),
            FolderError::Unc => "Network folders are not supported. Choose a folder on this computer.".into(),
            FolderError::DriveRoot => "Choose a folder, not a whole drive.".into(),
            FolderError::TooLong => "That folder path is too long. Choose a shorter one.".into(),
            FolderError::BadChar(c) => format!("A folder name cannot contain {}.", c),
            FolderError::Reserved(n) => format!("{} is a reserved Windows name. Choose another folder name.", n),
            FolderError::SystemFolder => "Do not install inside the Windows folder.".into(),
        }
    }
}

const RESERVED: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9", "LPT1", "LPT2",
    "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Checks an install folder and returns it in the form NSIS wants: backslashes, no trailing slash.
pub fn validate_folder(raw: &str) -> Result<String, FolderError> {
    let t = raw.trim();
    if t.is_empty() {
        return Err(FolderError::Empty);
    }
    let p = t.replace('/', "\\");
    if p.starts_with("\\\\") {
        return Err(FolderError::Unc);
    }
    let bytes = p.as_bytes();
    if bytes.len() < 2 || !bytes[0].is_ascii_alphabetic() || bytes[1] != b':' {
        return Err(FolderError::NotAbsolute);
    }
    let p = p.trim_end_matches('\\').to_string();
    if p.len() == 2 {
        return Err(FolderError::DriveRoot);
    }
    if p.as_bytes().get(2) != Some(&b'\\') {
        return Err(FolderError::NotAbsolute);
    }
    if p.chars().count() > 200 {
        return Err(FolderError::TooLong);
    }
    for (i, c) in p.chars().enumerate() {
        if matches!(c, '<' | '>' | '"' | '|' | '?' | '*') || (c as u32) < 0x20 {
            return Err(FolderError::BadChar(c));
        }
        if c == ':' && i != 1 {
            return Err(FolderError::BadChar(':'));
        }
    }
    let comps: Vec<&str> = p[3..].split('\\').collect();
    for comp in &comps {
        if comp.is_empty() {
            return Err(FolderError::NotAbsolute);
        }
        if comp.ends_with('.') || comp.ends_with(' ') {
            return Err(FolderError::BadChar(comp.chars().last().unwrap()));
        }
        let stem = comp.split('.').next().unwrap_or("").to_ascii_uppercase();
        if RESERVED.contains(&stem.as_str()) {
            return Err(FolderError::Reserved(stem));
        }
    }
    if comps[0].eq_ignore_ascii_case("windows") {
        return Err(FolderError::SystemFolder);
    }
    Ok(p)
}

#[derive(Debug, PartialEq)]
pub struct NsisCommand {
    /// Ordinary arguments, safe to pass as they are.
    pub args: Vec<String>,
    /// `/D=...`: pass this as a RAW argument, last, unquoted.
    pub raw_tail: String,
}

fn flag(name: &str, on: bool) -> String {
    format!("/{}={}", name, if on { 1 } else { 0 })
}

/// The silent installer command for these choices.
pub fn nsis_command(o: &InstallOptions) -> Result<NsisCommand, FolderError> {
    let folder = validate_folder(&o.folder)?;
    Ok(NsisCommand {
        args: vec![
            "/S".into(),
            if o.per_user { "/currentuser".into() } else { "/allusers".into() },
            flag("DESKTOP", o.desktop),
            flag("STARTMENU", o.start_menu),
            flag("ASSOC", o.open_with),
            flag("QUIET", o.quiet_updates),
        ],
        raw_tail: format!("/D={}", folder),
    })
}

#[derive(Debug, PartialEq, Clone, Copy)]
pub enum Mode {
    Setup,
    Uninstall,
}

#[derive(Debug, PartialEq)]
pub enum Cli {
    /// Show the window.
    Ui(Mode),
    /// A silent run, for example from the app's updater: no window, hand everything to the installer.
    Passthrough(Vec<String>),
    /// Build the final setup program (used by the build, never by people).
    Pack { stub: String, installer: String, out: String, installed_bytes: u64 },
    Version,
    /// Check that the attached installer is intact, without running it.
    Verify,
}

/// `args` is the command line without the program name.
pub fn parse_cli(args: &[String]) -> Result<Cli, String> {
    if args.iter().any(|a| a.eq_ignore_ascii_case("/S")) {
        return Ok(Cli::Passthrough(args.to_vec()));
    }
    match args.first().map(|s| s.as_str()) {
        Some("--version") => Ok(Cli::Version),
        Some("--verify") => Ok(Cli::Verify),
        Some("--uninstall") => Ok(Cli::Ui(Mode::Uninstall)),
        Some("--pack") => {
            if args.len() != 5 {
                return Err("usage: --pack <stub> <installer> <out> <installed-bytes>".into());
            }
            let n: u64 = args[4].parse().map_err(|_| "installed-bytes must be a whole number".to_string())?;
            Ok(Cli::Pack { stub: args[1].clone(), installer: args[2].clone(), out: args[3].clone(), installed_bytes: n })
        }
        _ => Ok(Cli::Ui(Mode::Setup)),
    }
}

#[derive(Debug, PartialEq)]
pub enum InstallResult {
    Ok,
    Cancelled,
    Failed(String),
}

/// What the installer's exit code means. NSIS: 0 success, 1 cancelled by the person,
/// 2 aborted by the installer itself. 3010 is "done, restart needed", which is still done.
pub fn describe_exit(code: Option<i32>) -> InstallResult {
    match code {
        Some(0) | Some(3010) => InstallResult::Ok,
        Some(1) => InstallResult::Cancelled,
        Some(2) => InstallResult::Failed("The installer stopped before it finished.".into()),
        Some(740) => InstallResult::Failed("Installing for all users needs administrator permission. Choose \"Just me\", or run setup as administrator.".into()),
        Some(c) if c < 0 || (c as u32) >= 0xC000_0000 => InstallResult::Failed(format!(
            "The installer crashed (code 0x{:08X}). Try again. If it keeps happening, run setup as administrator or report it.",
            c as u32
        )),
        Some(c) => InstallResult::Failed(format!("The installer stopped with code {}.", c)),
        None => InstallResult::Failed("The installer was closed before it finished.".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn opts() -> InstallOptions {
        InstallOptions {
            per_user: true,
            folder: "C:\\Users\\me\\AppData\\Local\\Programs\\Kanvaz".into(),
            start_menu: true,
            desktop: true,
            open_with: true,
            quiet_updates: false,
        }
    }

    #[test]
    fn good_folders_are_normalised() {
        assert_eq!(validate_folder("C:\\Program Files\\Kanvaz").unwrap(), "C:\\Program Files\\Kanvaz");
        assert_eq!(validate_folder("  d:/Apps/Kanvaz/  ").unwrap(), "d:\\Apps\\Kanvaz");
        assert_eq!(validate_folder("C:\\Users\\Zoë\\Kanvaz").unwrap(), "C:\\Users\\Zoë\\Kanvaz");
        assert_eq!(validate_folder("E:\\Kanvaz 9.9").unwrap(), "E:\\Kanvaz 9.9");
    }

    #[test]
    fn bad_folders_are_refused_with_a_reason() {
        assert_eq!(validate_folder(""), Err(FolderError::Empty));
        assert_eq!(validate_folder("   "), Err(FolderError::Empty));
        assert_eq!(validate_folder("Kanvaz"), Err(FolderError::NotAbsolute));
        assert_eq!(validate_folder("\\Kanvaz"), Err(FolderError::NotAbsolute));
        assert_eq!(validate_folder("C:Kanvaz"), Err(FolderError::NotAbsolute));
        assert_eq!(validate_folder("\\\\server\\share\\Kanvaz"), Err(FolderError::Unc));
        assert_eq!(validate_folder("C:\\"), Err(FolderError::DriveRoot));
        assert_eq!(validate_folder("C:"), Err(FolderError::DriveRoot));
        assert_eq!(validate_folder("C:\\Kan?vaz"), Err(FolderError::BadChar('?')));
        assert_eq!(validate_folder("C:\\a\"b"), Err(FolderError::BadChar('"')));
        assert_eq!(validate_folder("C:\\a|b"), Err(FolderError::BadChar('|')));
        assert_eq!(validate_folder("C:\\a\\b:c"), Err(FolderError::BadChar(':')));
        assert_eq!(validate_folder("C:\\Kanvaz."), Err(FolderError::BadChar('.')));
        assert_eq!(validate_folder("C:\\Kanvaz \\x"), Err(FolderError::BadChar(' ')));
        assert_eq!(validate_folder("C:\\a\\\\b"), Err(FolderError::NotAbsolute));
        assert_eq!(validate_folder("C:\\Games\\CON"), Err(FolderError::Reserved("CON".into())));
        assert_eq!(validate_folder("C:\\Games\\nul.txt"), Err(FolderError::Reserved("NUL".into())));
        assert_eq!(validate_folder("C:\\Windows\\Kanvaz"), Err(FolderError::SystemFolder));
        assert_eq!(validate_folder("c:\\WINDOWS"), Err(FolderError::SystemFolder));
        assert_eq!(validate_folder(&format!("C:\\{}", "a".repeat(250))), Err(FolderError::TooLong));
        assert!(FolderError::BadChar('?').message().contains('?'));
    }

    #[test]
    fn the_silent_command_has_the_folder_last_and_unquoted() {
        let c = nsis_command(&opts()).unwrap();
        assert_eq!(c.args, vec!["/S", "/currentuser", "/DESKTOP=1", "/STARTMENU=1", "/ASSOC=1", "/QUIET=0"]);
        assert_eq!(c.raw_tail, "/D=C:\\Users\\me\\AppData\\Local\\Programs\\Kanvaz");
        assert!(!c.raw_tail.contains('"'));
        let mut o = opts();
        o.per_user = false;
        o.desktop = false;
        o.start_menu = false;
        o.open_with = false;
        o.quiet_updates = true;
        o.folder = "C:\\Program Files\\Kanvaz".into();
        let c = nsis_command(&o).unwrap();
        assert_eq!(c.args, vec!["/S", "/allusers", "/DESKTOP=0", "/STARTMENU=0", "/ASSOC=0", "/QUIET=1"]);
        assert_eq!(c.raw_tail, "/D=C:\\Program Files\\Kanvaz", "spaces stay unquoted");
    }

    #[test]
    fn an_invalid_folder_never_reaches_the_installer() {
        let mut o = opts();
        o.folder = "C:\\Windows".into();
        assert_eq!(nsis_command(&o), Err(FolderError::SystemFolder));
    }

    #[test]
    fn options_arrive_from_the_window_as_camel_case_json() {
        let j = r#"{"perUser":true,"folder":"C:\\Kanvaz","startMenu":true,"desktop":false,"openWith":true,"quietUpdates":false}"#;
        let o: InstallOptions = serde_json::from_str(j).unwrap();
        assert!(o.per_user && o.start_menu && !o.desktop && o.open_with && !o.quiet_updates);
        assert_eq!(o.folder, "C:\\Kanvaz");
        assert!(serde_json::from_str::<InstallOptions>(r#"{"perUser":true}"#).is_err(), "missing fields are an error");
    }

    fn v(a: &[&str]) -> Vec<String> {
        a.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn the_command_line() {
        assert_eq!(parse_cli(&[]).unwrap(), Cli::Ui(Mode::Setup));
        assert_eq!(parse_cli(&v(&["--uninstall"])).unwrap(), Cli::Ui(Mode::Uninstall));
        assert_eq!(parse_cli(&v(&["--version"])).unwrap(), Cli::Version);
        assert_eq!(parse_cli(&v(&["--verify"])).unwrap(), Cli::Verify);
        assert_eq!(parse_cli(&v(&["something-else"])).unwrap(), Cli::Ui(Mode::Setup));
        /* the updater's silent run goes straight through, in any case */
        assert_eq!(parse_cli(&v(&["/S", "--updated"])).unwrap(), Cli::Passthrough(v(&["/S", "--updated"])));
        assert_eq!(parse_cli(&v(&["--updated", "/s", "/D=C:\\K"])).unwrap(), Cli::Passthrough(v(&["--updated", "/s", "/D=C:\\K"])));
        assert_eq!(
            parse_cli(&v(&["--pack", "a.exe", "b.exe", "c.exe", "12345"])).unwrap(),
            Cli::Pack { stub: "a.exe".into(), installer: "b.exe".into(), out: "c.exe".into(), installed_bytes: 12345 }
        );
        assert!(parse_cli(&v(&["--pack", "a", "b"])).is_err());
        assert!(parse_cli(&v(&["--pack", "a", "b", "c", "lots"])).is_err());
    }

    #[test]
    fn exit_codes_have_plain_meanings() {
        assert_eq!(describe_exit(Some(0)), InstallResult::Ok);
        assert_eq!(describe_exit(Some(3010)), InstallResult::Ok);
        assert_eq!(describe_exit(Some(1)), InstallResult::Cancelled);
        match describe_exit(Some(740)) {
            InstallResult::Failed(m) => assert!(m.contains("administrator")),
            other => panic!("{:?}", other),
        }
        match describe_exit(Some(2)) {
            InstallResult::Failed(m) => assert!(m.contains("stopped")),
            other => panic!("{:?}", other),
        }
        match describe_exit(Some(99)) {
            InstallResult::Failed(m) => assert!(m.contains("99")),
            other => panic!("{:?}", other),
        }
        match describe_exit(Some(-1073740791)) {
            InstallResult::Failed(m) => assert!(m.contains("crashed") && m.contains("0xC0000409"), "{}", m),
            other => panic!("{:?}", other),
        }
        assert!(matches!(describe_exit(None), InstallResult::Failed(_)));
    }
}

//! Messages from the setup window to the stub, and what the stub lets the window open.
//!
//! The window is a web page, so everything it sends is treated as untrusted input: it is
//! size-limited, parsed into a closed set of commands, and links are checked against an
//! allowlist before anything is opened.

use crate::args::InstallOptions;
use serde::Deserialize;

pub const MAX_MESSAGE: usize = 8 * 1024;
pub const SUPPORT_EMAIL: &str = "atharva.patil.cg@gmail.com";

#[derive(Debug, Deserialize, PartialEq)]
#[serde(tag = "cmd", rename_all = "camelCase")]
pub enum Message {
    #[serde(rename_all = "camelCase")]
    Start {
        kind: String,
        options: InstallOptions,
        #[serde(default)]
        keep_data: bool,
    },
    Browse {
        id: u64,
        current: String,
    },
    Size {
        dpr: f64,
    },
    Cancel,
    Close,
    Minimize,
    Drag,
    Finish {
        launch: bool,
    },
    Open {
        url: String,
    },
}

pub fn parse(raw: &str) -> Result<Message, String> {
    if raw.len() > MAX_MESSAGE {
        return Err("message too large".into());
    }
    serde_json::from_str::<Message>(raw).map_err(|e| format!("bad message: {}", e))
}

const HOSTS: [&str; 4] = ["github.com", "p4inz-code.github.io", "discord.gg", "atharvapatil.tech"];

/// May the window ask the stub to open this? Only https links to our own pages, and a
/// mailto to the support address.
pub fn allowed_url(url: &str) -> bool {
    if url.len() > 2048 || url.chars().any(|c| (c as u32) < 0x20 || c == ' ') {
        return false;
    }
    if let Some(rest) = url.strip_prefix("mailto:") {
        let addr = rest.split('?').next().unwrap_or("");
        return addr.eq_ignore_ascii_case(SUPPORT_EMAIL);
    }
    let rest = match url.strip_prefix("https://") {
        Some(r) => r,
        None => return false,
    };
    let host = rest.split(|c| c == '/' || c == '?' || c == '#').next().unwrap_or("");
    if host.contains('@') || host.contains(':') {
        return false;
    }
    HOSTS.iter().any(|h| host.eq_ignore_ascii_case(h))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_command_parses() {
        let start = r#"{"cmd":"start","kind":"install","options":{"perUser":true,"folder":"C:\\K","startMenu":true,"desktop":true,"openWith":true,"quietUpdates":false},"keepData":true}"#;
        match parse(start).unwrap() {
            Message::Start { kind, options, keep_data } => {
                assert_eq!(kind, "install");
                assert_eq!(options.folder, "C:\\K");
                assert!(keep_data);
            }
            other => panic!("{:?}", other),
        }
        let no_keep = r#"{"cmd":"start","kind":"uninstall","options":{"perUser":true,"folder":"C:\\K","startMenu":true,"desktop":true,"openWith":true,"quietUpdates":false}}"#;
        assert!(matches!(parse(no_keep).unwrap(), Message::Start { keep_data: false, .. }));
        assert_eq!(parse(r#"{"cmd":"browse","id":7,"current":"C:\\K"}"#).unwrap(), Message::Browse { id: 7, current: "C:\\K".into() });
        assert_eq!(parse(r#"{"cmd":"size","dpr":1.53}"#).unwrap(), Message::Size { dpr: 1.53 });
        assert_eq!(parse(r#"{"cmd":"cancel"}"#).unwrap(), Message::Cancel);
        assert_eq!(parse(r#"{"cmd":"close"}"#).unwrap(), Message::Close);
        assert_eq!(parse(r#"{"cmd":"minimize"}"#).unwrap(), Message::Minimize);
        assert_eq!(parse(r#"{"cmd":"drag"}"#).unwrap(), Message::Drag);
        assert_eq!(parse(r#"{"cmd":"finish","launch":true}"#).unwrap(), Message::Finish { launch: true });
        assert_eq!(parse(r#"{"cmd":"open","url":"https://github.com/p4inz-code/kanvaz"}"#).unwrap(), Message::Open { url: "https://github.com/p4inz-code/kanvaz".into() });
    }

    #[test]
    fn nonsense_is_refused() {
        for bad in ["", "not json", "{}", r#"{"cmd":"format-disk"}"#, r#"{"cmd":"finish"}"#, r#"{"cmd":"browse","id":"x","current":""}"#, r#"["cmd"]"#, "null", r#"{"cmd":"start"}"#] {
            assert!(parse(bad).is_err(), "should refuse: {}", bad);
        }
        let huge = format!(r#"{{"cmd":"open","url":"https://github.com/{}"}}"#, "a".repeat(MAX_MESSAGE));
        assert!(parse(&huge).is_err(), "oversized messages are refused before parsing");
    }

    #[test]
    fn only_our_own_links_open() {
        for ok in [
            "https://github.com/p4inz-code/kanvaz/issues/new",
            "https://p4inz-code.github.io/kanvaz/guide/installation.html",
            "https://discord.gg/8UKt8s5FbW",
            "https://GITHUB.COM/p4inz-code",
            "https://github.com",
            "mailto:atharva.patil.cg@gmail.com?subject=Kanvaz%20problem&body=hello",
            "mailto:Atharva.Patil.CG@gmail.com",
        ] {
            assert!(allowed_url(ok), "should open: {}", ok);
        }
        for bad in [
            "http://github.com/p4inz-code",
            "https://evil.example/kanvaz",
            "https://github.com.evil.example/x",
            "https://github.com@evil.example/x",
            "https://github.com:8443/x",
            "https://evilgithub.com/x",
            "file:///C:/Windows/System32/cmd.exe",
            "javascript:alert(1)",
            "ms-msdt:/id PCWDiagnostic",
            "mailto:someone-else@example.com",
            "mailto:",
            "https://github.com/a b",
            "https://github.com/\u{0007}",
            "calc.exe",
            "",
        ] {
            assert!(!allowed_url(bad), "should refuse: {}", bad);
        }
        assert!(!allowed_url(&format!("https://github.com/{}", "a".repeat(3000))));
    }
}

//! The window: tao for the window, wry (WebView2) for the page, and a worker thread that
//! runs the attached installer silently and reports real progress.

use kanvaz_setup::args::{self, Cli, InstallResult, Mode};
use kanvaz_setup::ipc::{self, Message};
use kanvaz_setup::payload;
use kanvaz_setup::progress::{self, Tracker};
use serde_json::json;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy};
use tao::window::WindowBuilder;
use wry::WebViewBuilder;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

const UI_HTML: &str = include_str!("../../ui/index.html");

enum UserEvent {
    Cmd(Message),
    Eval(String),
    Quit,
}

fn temp_dir() -> PathBuf {
    let d = std::env::temp_dir().join(format!("kanvaz-setup-{}", std::process::id()));
    let _ = std::fs::create_dir_all(&d);
    d
}

fn env_path(var: &str, fallback: &str) -> String {
    std::env::var(var).unwrap_or_else(|_| fallback.to_string())
}

/// Silent run for the updater: extract, run with the same arguments, return its exit code.
fn passthrough(argv: &[String]) -> i32 {
    let exe = match std::env::current_exe() {
        Ok(e) => e,
        Err(_) => return 3,
    };
    let dir = temp_dir();
    let installer = dir.join("installer.exe");
    let footer = match payload::extract(&exe, &installer) {
        Ok(f) => f,
        Err(_) => {
            // A damaged file leaves nothing behind.
            let _ = std::fs::remove_dir_all(&dir);
            return 4;
        }
    };
    let _ = footer;
    let mut cmd = Command::new(&installer);
    // Everything the updater sent goes through unchanged, including a /D= that must stay unquoted.
    #[cfg(windows)]
    {
        for a in argv {
            if a.to_ascii_uppercase().starts_with("/D=") {
                cmd.raw_arg(a);
            } else {
                cmd.arg(a);
            }
        }
    }
    #[cfg(not(windows))]
    cmd.args(argv);
    let code = cmd.status().ok().and_then(|s| s.code()).unwrap_or(5);
    let _ = std::fs::remove_dir_all(&dir);
    code
}

fn js_call(name: &str, value: serde_json::Value) -> String {
    format!("window.{}&&window.{}({})", name, name, value)
}

fn run_install(proxy: EventLoopProxy<UserEvent>, cancel: Arc<AtomicBool>, opts: args::InstallOptions, exe: PathBuf) {
    let say = |v: serde_json::Value| {
        let _ = proxy.send_event(UserEvent::Eval(js_call("kzDone", v)));
    };
    let cmd = match args::nsis_command(&opts) {
        Ok(c) => c,
        Err(e) => return say(json!({ "ok": false, "message": e.message() })),
    };
    let dir = temp_dir();
    let installer = dir.join("installer.exe");
    let footer = match payload::extract(&exe, &installer) {
        Ok(f) => f,
        Err(payload::PayloadError::HashMismatch) => {
            return say(json!({ "ok": false, "message": "The setup file is damaged. Download it again." }))
        }
        Err(payload::PayloadError::NoPayload) => {
            return say(json!({ "ok": false, "message": "This setup file has no installer attached." }))
        }
        Err(e) => return say(json!({ "ok": false, "message": format!("Could not unpack the installer: {:?}", e) })),
    };

    let folder = PathBuf::from(opts.folder.trim().replace('/', "\\"));
    // Only a folder this run creates is cleaned up afterwards. An existing install is never deleted.
    let created_here = !folder.exists();
    let mut c = Command::new(&installer);
    c.args(&cmd.args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    c.raw_arg(&cmd.raw_tail);
    #[cfg(not(windows))]
    c.arg(&cmd.raw_tail);

    let mut child = match c.spawn() {
        Ok(ch) => ch,
        Err(e) => {
            let code = e.raw_os_error();
            let msg = match args::describe_exit(code) {
                InstallResult::Failed(m) if code == Some(740) => m,
                _ => format!("Could not start the installer: {}", e),
            };
            let _ = std::fs::remove_dir_all(&dir);
            return say(json!({ "ok": false, "message": msg }));
        }
    };

    let start = Instant::now();
    let mut tracker = Tracker::install(footer.installed_bytes, opts.open_with);
    let result = loop {
        if cancel.load(Ordering::SeqCst) {
            let _ = child.kill();
            let _ = child.wait();
            break InstallResult::Cancelled;
        }
        match child.try_wait() {
            Ok(Some(status)) => break args::describe_exit(status.code()),
            Ok(None) => {}
            Err(e) => break InstallResult::Failed(format!("Lost track of the installer: {}", e)),
        }
        let p = tracker.update(progress::dir_size(&folder), start.elapsed().as_millis() as u64);
        let _ = proxy.send_event(UserEvent::Eval(js_call(
            "kzProgress",
            json!({ "fraction": p.fraction, "label": p.label, "detail": p.detail, "eta": p.eta }),
        )));
        std::thread::sleep(Duration::from_millis(250));
    };
    let _ = std::fs::remove_dir_all(&dir);
    if created_here && !matches!(result, InstallResult::Ok) {
        let _ = std::fs::remove_dir_all(&folder);
    }
    match result {
        InstallResult::Ok => {
            let f = tracker.finished();
            let _ = proxy.send_event(UserEvent::Eval(js_call("kzProgress", json!({ "fraction": f.fraction, "label": f.label }))));
            say(json!({ "ok": true }));
        }
        InstallResult::Cancelled => {
            let _ = proxy.send_event(UserEvent::Quit);
        }
        InstallResult::Failed(m) => say(json!({ "ok": false, "message": m })),
    }
}

fn launch_app(folder: &Path) {
    let exe = folder.join("Kanvaz.exe");
    if exe.exists() {
        let _ = Command::new(exe).current_dir(folder).spawn();
    }
}

fn host_script(mode: Mode) -> String {
    let user = format!("{}\\Programs\\Kanvaz", env_path("LOCALAPPDATA", "C:\\Users\\Public\\AppData\\Local"));
    let machine = format!("{}\\Kanvaz", env_path("ProgramFiles", "C:\\Program Files"));
    let mode = if mode == Mode::Uninstall { "uninstall" } else { "setup" };
    // Real values for the page: the version this setup was built for and the size the installer
    // will write, read from the attached installer's footer. Nothing is shown that was not measured.
    let version = option_env!("KZ_APP_VERSION").unwrap_or("");
    let installed_mb = std::env::current_exe()
        .ok()
        .and_then(|e| std::fs::File::open(e).ok())
        .and_then(|mut f| payload::read_footer(&mut f).ok())
        .map(|f| (f.installed_bytes + 1_048_575) / 1_048_576)
        .unwrap_or(0);
    format!(
        r#"(function(){{
  var pending={{}},nid=1;
  function send(o){{window.ipc.postMessage(JSON.stringify(o))}}
  window.__kzResolve=function(id,v){{var f=pending[id];if(f){{delete pending[id];f(v)}}}};
  window.kzHost={{
    mode:{mode},
    version:{version},
    installedMb:{installed_mb},
    defaults:{{userFolder:{user},machineFolder:{machine}}},
    open:function(u){{send({{cmd:'open',url:u}})}},
    close:function(){{send({{cmd:'close'}})}},
    reportSize:function(){{send({{cmd:'size',dpr:window.devicePixelRatio||1}})}},
    minimize:function(){{send({{cmd:'minimize'}})}},
    drag:function(){{send({{cmd:'drag'}})}},
    cancel:function(){{send({{cmd:'cancel'}})}},
    finish:function(o){{send({{cmd:'finish',launch:!!(o&&o.launch)}})}},
    browse:function(cur){{return new Promise(function(res){{var id=nid++;pending[id]=res;send({{cmd:'browse',id:id,current:cur||''}})}})}},
    start:function(a){{send({{cmd:'start',kind:a.kind,options:a.options,keepData:!!a.keepData}})}}
  }};
  function size(){{window.kzHost.reportSize()}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',size);else size();
  window.addEventListener('load',size);
  setTimeout(size,250);setTimeout(size,900);setTimeout(size,2000);
}})();"#,
        mode = serde_json::to_string(mode).unwrap(),
        user = serde_json::to_string(&user).unwrap(),
        machine = serde_json::to_string(&machine).unwrap(),
        version = serde_json::to_string(version).unwrap(),
        installed_mb = installed_mb,
    )
}

pub fn run(cli: Cli) -> i32 {
    let mode = match cli {
        Cli::Passthrough(argv) => return passthrough(&argv),
        Cli::Ui(m) => m,
        _ => return 2,
    };

    let event_loop = EventLoopBuilder::<UserEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    // For automated tests only: keep the window off the visible desktop.
    let offscreen = std::env::var_os("KZ_SETUP_OFFSCREEN").is_some();
    let mut wb = WindowBuilder::new()
        .with_title("Kanvaz Setup")
        .with_inner_size(LogicalSize::new(980.0, 620.0))
        .with_resizable(false)
        .with_decorations(false)
        .with_transparent(true);
    if offscreen {
        wb = wb.with_position(tao::dpi::LogicalPosition::new(-4000.0, -4000.0));
    }
    let window = wb.build(&event_loop).expect("window");

    let ipc_proxy = proxy.clone();
    let webview = WebViewBuilder::new()
        .with_transparent(true)
        .with_html(UI_HTML)
        .with_initialization_script(host_script(mode))
        .with_ipc_handler(move |req| match ipc::parse(req.body()) {
            Ok(m) => {
                let _ = ipc_proxy.send_event(UserEvent::Cmd(m));
            }
            Err(_) => {}
        })
        .build(&window)
        .expect("webview");

    let exe = std::env::current_exe().unwrap_or_default();
    let cancel = Arc::new(AtomicBool::new(false));
    let mut folder_used: Option<PathBuf> = None;
    let mut running = false;
    let mut placed = false;

    event_loop.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        match event {
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => {
                cancel.store(true, Ordering::SeqCst);
                *flow = ControlFlow::Exit;
            }
            Event::UserEvent(UserEvent::Quit) => *flow = ControlFlow::Exit,
            Event::UserEvent(UserEvent::Eval(js)) => {
                let _ = webview.evaluate_script(&js);
            }
            Event::UserEvent(UserEvent::Cmd(m)) => match m {
                Message::Size { dpr } => {
                    // The page's own pixel ratio decides the size, so the viewport is exactly 980 by 620.
                    let d = if dpr.is_finite() { dpr.clamp(0.5, 4.0) } else { 1.0 };
                    window.set_inner_size(tao::dpi::PhysicalSize::new((980.0 * d).round() as u32, (620.0 * d).round() as u32));
                    if !offscreen && !placed {
                        placed = true;
                        if let Some(m) = window.current_monitor() {
                            let (ms, mp, ws) = (m.size(), m.position(), window.outer_size());
                            let x = mp.x + (ms.width as i32 - ws.width as i32) / 2;
                            let y = mp.y + (ms.height as i32 - ws.height as i32) / 2;
                            window.set_outer_position(tao::dpi::PhysicalPosition::new(x, y));
                        }
                    }
                }
                Message::Drag => {
                    let _ = window.drag_window();
                }
                Message::Minimize => window.set_minimized(true),
                Message::Close | Message::Cancel => {
                    cancel.store(true, Ordering::SeqCst);
                    // Give a running install a moment to stop its installer before the window goes.
                    if running {
                        std::thread::sleep(Duration::from_millis(400));
                    }
                    *flow = ControlFlow::Exit;
                }
                Message::Finish { launch } => {
                    if launch {
                        if let Some(f) = &folder_used {
                            launch_app(f);
                        }
                    }
                    *flow = ControlFlow::Exit;
                }
                Message::Open { url } => {
                    if ipc::allowed_url(&url) {
                        let _ = open::that(url);
                    }
                }
                Message::Browse { id, current } => {
                    let mut dlg = rfd::FileDialog::new().set_title("Choose the Kanvaz install folder");
                    if Path::new(&current).exists() {
                        dlg = dlg.set_directory(&current);
                    }
                    let picked = dlg.pick_folder().map(|p| {
                        // Keep "Kanvaz" in the name so the app does not land loose in a shared folder.
                        let s = p.to_string_lossy().to_string();
                        if s.to_ascii_lowercase().ends_with("kanvaz") { s } else { format!("{}\\Kanvaz", s.trim_end_matches('\\')) }
                    });
                    let _ = webview.evaluate_script(&format!("window.__kzResolve({},{})", id, serde_json::to_string(&picked).unwrap()));
                }
                Message::Start { kind, options, .. } => {
                    if running {
                        return;
                    }
                    if kind != "install" {
                        let _ = webview.evaluate_script(&js_call(
                            "kzDone",
                            json!({ "ok": false, "message": "Uninstall from this window is not available yet. Use Apps and features in Windows settings." }),
                        ));
                        return;
                    }
                    running = true;
                    folder_used = Some(PathBuf::from(options.folder.trim().replace('/', "\\")));
                    cancel.store(false, Ordering::SeqCst);
                    let (p, c, e) = (proxy.clone(), cancel.clone(), exe.clone());
                    std::thread::spawn(move || run_install(p, c, options, e));
                }
            },
            _ => {}
        }
    });
}

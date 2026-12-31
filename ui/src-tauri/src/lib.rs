use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            eprintln!("[SETUP] Step 0: setup started");
            // Disable log plugin to check if file logging caused access denied
            /*
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            */
            eprintln!("[SETUP] Step 1: building tray menu");
            let show_i = MenuItem::with_id(app, "show", "Show JARVIS", true, None::<&str>)?;
            let hide_i = MenuItem::with_id(app, "hide", "Hide JARVIS", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit JARVIS", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &hide_i, &quit_i])?;

            eprintln!("[SETUP] Step 2: building tray icon");
            let icon = app.default_window_icon().cloned();
            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("JARVIS - Local AI Assistant");
            if let Some(ic) = icon {
                tray_builder = tray_builder.icon(ic);
            }
            let _tray = tray_builder
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                            let _ = window.emit("jarvis-summon", ());
                        }
                    }
                    "hide" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.hide();
                            let _ = window.emit("jarvis-dismiss", ());
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                                let _ = window.emit("jarvis-dismiss", ());
                            } else {
                                let _ = window.show();
                                let _ = window.unminimize();
                                let _ = window.set_focus();
                                let _ = window.emit("jarvis-summon", ());
                            }
                        }
                    }
                })
                .build(app)?;

            eprintln!("[SETUP] Step 3: registering global shortcut");
            let candidate_shortcuts = ["Control+Space", "Control+Shift+Space", "Alt+Space", "Control+Alt+Space"];
            let handle = app.handle().clone();
            let mut registered = false;

            for sc_str in candidate_shortcuts {
                if let Ok(sc) = sc_str.parse::<Shortcut>() {
                    let h = handle.clone();
                    if let Ok(_) = app.global_shortcut().on_shortcut(sc, move |_app, _shortcut, event| {
                        if event.state() == ShortcutState::Pressed {
                            if let Some(window) = h.get_webview_window("main") {
                                if window.is_visible().unwrap_or(false) {
                                    let _ = window.hide();
                                    let _ = window.emit("jarvis-dismiss", ());
                                } else {
                                    let _ = window.show();
                                    let _ = window.unminimize();
                                    let _ = window.set_focus();
                                    let _ = window.emit("jarvis-summon", ());
                                }
                            }
                        }
                    }) {
                        eprintln!("[SETUP] Successfully registered global shortcut: {}", sc_str);
                        registered = true;
                        break;
                    } else {
                        eprintln!("[SETUP] Could not register {}, trying fallback...", sc_str);
                    }
                }
            }
            if !registered {
                eprintln!("[SETUP] Notice: System hotkeys reserved by OS; tray icon toggle active.");
            }

            // 4. Intercept Window Close to keep app running in Tray
            if let Some(window) = app.get_webview_window("main") {
                let w = window.clone();
                window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = w.hide();
                        let _ = w.emit("jarvis-dismiss", ());
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}

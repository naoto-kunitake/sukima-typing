mod commands;
mod login_item;
mod placement;
mod settings;
mod system;
mod tray;
mod window;

use std::path::PathBuf;
use std::sync::Mutex;

use tauri::Manager;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use settings::Settings;
use window::{MAIN_WINDOW, SETTINGS_WINDOW};

struct AppState {
    settings: Mutex<Settings>,
    settings_path: PathBuf,
    /// ドラッグを始めたときのウィンドウの位置。閉じるときの位置と違えば、利用者が動かしたと分かる
    drag_origin: Mutex<Option<tauri::PhysicalPosition<i32>>>,
    menu: tray::MenuItems,
}

fn current_settings(app: &tauri::AppHandle) -> Settings {
    app.state::<AppState>()
        .settings
        .lock()
        .map(|settings| settings.clone())
        .unwrap_or_default()
}

fn store_settings(app: &tauri::AppHandle, next: &Settings) -> Result<(), String> {
    let state = app.state::<AppState>();
    settings::save(&state.settings_path, next).map_err(|error| error.to_string())?;
    if let Ok(mut current) = state.settings.lock() {
        *current = next.clone();
    }
    Ok(())
}

fn apply_login_item(app: &tauri::AppHandle, settings: &Settings) -> Result<(), String> {
    let executable = std::env::current_exe().map_err(|error| error.to_string())?;
    // 開発用の起動で定義に触れると、置かれたアプリのための定義を、開発用の場所で上書きしたり消したりする
    if !login_item::is_installed(&executable) {
        return Ok(());
    }
    let agents = app
        .path()
        .home_dir()
        .map_err(|error| error.to_string())?
        .join("Library/LaunchAgents");
    login_item::apply(
        &agents,
        &app.config().identifier,
        &executable,
        settings.launch_at_login,
    )
    .map_err(|error| error.to_string())
}

fn handle_shortcut(app: &tauri::AppHandle) {
    if window::is_visible(app, MAIN_WINDOW) {
        window::hide_main_window(app, true);
    } else {
        window::show_main_window(app);
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        handle_shortcut(app);
                    }
                })
                .build(),
        )
        .setup(|app| {
            // 既定のままだと、設定を読むまでの間、Dockにアイコンが出る
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let settings_path = app.path().app_config_dir()?.join("settings.json");
            let loaded = settings::load(&settings_path, system::detect_language());
            let menu = tray::build(app, &loaded)?;
            let is_registered = app
                .global_shortcut()
                .register(loaded.shortcut.as_str())
                .is_ok();
            app.manage(AppState {
                settings: Mutex::new(loaded.clone()),
                settings_path,
                drag_origin: Mutex::new(None),
                menu,
            });

            let handle = app.handle();
            window::place_main_window(handle, &loaded);
            tray::apply_language(handle, &loaded);
            tray::apply_icon(handle, &loaded);
            window::apply_dock_icon(handle, &loaded);
            // アプリを別の場所へ移した後も、定義が今の場所を指すように、起動のたびに書き直す。書けなくても、起動は続ける。
            // オフのときは触らない。設定のファイルを読めずに既定で始めたときに、利用者が置いた定義を消さないため
            if loaded.launch_at_login {
                let _ = apply_login_item(handle, &loaded);
            }
            // ホットキーがないと、ウィンドウを開く手段がメニューバーだけになる。別のホットキーを選べる画面を出す
            if !is_registered {
                window::show_settings_window(handle);
            }
            Ok(())
        })
        .on_window_event(|window, event| match (window.label(), event) {
            (MAIN_WINDOW, tauri::WindowEvent::Focused(false)) => {
                let app = window.app_handle();
                if current_settings(app).hide_on_blur {
                    window::hide_main_window(app, false);
                }
            }
            // 閉じるボタンで破棄すると、次に設定を開くときにウィンドウがない
            (SETTINGS_WINDOW, tauri::WindowEvent::CloseRequested { api, .. }) => {
                api.prevent_close();
                let _ = window.hide();
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            commands::hide_window,
            commands::start_drag,
            commands::open_settings,
            commands::get_settings,
            commands::app_version,
            commands::accent_color,
            commands::open_repository,
            commands::open_issues,
            commands::reveal_settings_file,
            commands::pause_shortcut,
            commands::resume_shortcut,
            commands::is_shortcut_registered,
            commands::update_settings
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // 起動中にもう一度起動されたら、設定画面を出す。メニューバーのアイコンを隠した利用者が、設定へ戻る入口になる
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                window::show_settings_window(app);
            }
        });
}

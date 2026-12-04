use tauri::Manager;
use tauri_plugin_global_shortcut::GlobalShortcutExt;

use crate::settings::Settings;
use crate::{AppState, apply_login_item, current_settings, store_settings, system, tray, window};

/// 画面側が、この値を見て利用者の言語の知らせに置き換える
const SHORTCUT_UNAVAILABLE: &str = "shortcut-unavailable";
const REPOSITORY_URL: &str = "https://github.com/naoto-kunitake/sukima-typing";
const ISSUES_URL: &str = "https://github.com/naoto-kunitake/sukima-typing/issues";

#[tauri::command]
pub fn hide_window(app: tauri::AppHandle) {
    window::hide_main_window(&app, true);
}

#[tauri::command]
pub fn start_drag(app: tauri::AppHandle, window: tauri::WebviewWindow) {
    window::remember_drag_origin(&app, &window);
    // ドラッグを始められなくても、打つことはできる
    let _ = window.start_dragging();
}

#[tauri::command]
pub fn open_settings(app: tauri::AppHandle) {
    window::show_settings_window(&app);
}

#[tauri::command]
pub fn get_settings(app: tauri::AppHandle) -> Settings {
    current_settings(&app)
}

#[tauri::command]
pub fn app_version(app: tauri::AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
pub fn accent_color() -> &'static str {
    system::accent_color()
}

#[tauri::command]
pub fn open_repository() {
    system::open_url(REPOSITORY_URL);
}

#[tauri::command]
pub fn open_issues() {
    system::open_url(ISSUES_URL);
}

#[tauri::command]
pub fn reveal_settings_file(app: tauri::AppHandle) {
    // 一度も設定を変えていないと、ファイルがまだない。Finderで示せるように書き出す
    let _ = store_settings(&app, &current_settings(&app));
    system::reveal_in_finder(&app.state::<AppState>().settings_path);
}

#[tauri::command]
pub fn pause_shortcut(app: tauri::AppHandle) {
    // 登録が残っていなくても、止めた状態にはなっている
    let _ = app
        .global_shortcut()
        .unregister(current_settings(&app).shortcut.as_str());
}

#[tauri::command]
pub fn resume_shortcut(app: tauri::AppHandle) {
    // 登録できなかったことは、設定画面が`is_shortcut_registered`で確かめて知らせる
    let _ = app
        .global_shortcut()
        .register(current_settings(&app).shortcut.as_str());
}

#[tauri::command]
pub fn is_shortcut_registered(app: tauri::AppHandle) -> bool {
    app.global_shortcut()
        .is_registered(current_settings(&app).shortcut.as_str())
}

#[tauri::command]
pub fn update_settings(app: tauri::AppHandle, settings: Settings) -> Result<Settings, String> {
    let next = settings.normalized();
    let previous = current_settings(&app);

    if next.shortcut != previous.shortcut {
        let shortcuts = app.global_shortcut();
        // 前のホットキーの登録が残っていなくても、新しいホットキーは登録できる
        let _ = shortcuts.unregister(previous.shortcut.as_str());
        if shortcuts.register(next.shortcut.as_str()).is_err() {
            let _ = shortcuts.register(previous.shortcut.as_str());
            return Err(SHORTCUT_UNAVAILABLE.to_string());
        }
        tray::apply_shortcut(&app, &next);
    }

    let is_login_item_changed = next.launch_at_login != previous.launch_at_login;
    // 定義を置けたときだけ保存する。置けないのに、設定だけがオンになることを避ける
    let saved = if is_login_item_changed {
        apply_login_item(&app, &next)
    } else {
        Ok(())
    }
    .and_then(|()| store_settings(&app, &next));
    if let Err(error) = saved {
        // 保存できなかったのに、登録や定義だけが新しいまま残ると、画面に出ている設定と動きが食い違う
        if next.shortcut != previous.shortcut {
            let shortcuts = app.global_shortcut();
            let _ = shortcuts.unregister(next.shortcut.as_str());
            let _ = shortcuts.register(previous.shortcut.as_str());
            tray::apply_shortcut(&app, &previous);
        }
        if is_login_item_changed {
            let _ = apply_login_item(&app, &previous);
        }
        return Err(error);
    }
    window::notify_settings_changed(&app);

    let is_placement_changed = next.window_dimensions() != previous.window_dimensions()
        || next.window_position != previous.window_position
        || next.window_placement != previous.window_placement
        || next.display != previous.display;
    if is_placement_changed {
        window::place_main_window(&app, &next);
    }
    if next.language != previous.language {
        tray::apply_language(&app, &next);
    }
    if next.show_tray_icon != previous.show_tray_icon {
        tray::apply_icon(&app, &next);
    }
    if next.show_dock_icon != previous.show_dock_icon {
        window::apply_dock_icon(&app, &next);
    }
    Ok(next)
}

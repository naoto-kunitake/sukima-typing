use tauri::Manager;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;

use crate::AppState;
use crate::settings::Settings;
use crate::window::{self, SETTINGS_WINDOW};

const TRAY_ID: &str = "main";

const MENU_OPEN: &str = "open";
const MENU_SETTINGS: &str = "settings";
const MENU_QUIT: &str = "quit";

/// 言語やホットキーが変わったときに、名前とキーの表記を書き換えるメニューの項目
pub struct MenuItems {
    pub open: MenuItem<tauri::Wry>,
    pub settings: MenuItem<tauri::Wry>,
    pub quit: MenuItem<tauri::Wry>,
}

pub fn build(app: &tauri::App, settings: &Settings) -> tauri::Result<MenuItems> {
    let language = settings.language;
    let open = MenuItem::with_id(
        app,
        MENU_OPEN,
        language.open_label(),
        true,
        Some(settings.shortcut.as_str()),
    )
    // キーの表記を付けられなくても、メニューは出す。表記の失敗で起動を止めない
    .or_else(|_| MenuItem::with_id(app, MENU_OPEN, language.open_label(), true, None::<&str>))?;
    let settings_item = MenuItem::with_id(
        app,
        MENU_SETTINGS,
        language.settings_label(),
        true,
        Some("Cmd+,"),
    )?;
    let quit = MenuItem::with_id(app, MENU_QUIT, language.quit_label(), true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &open,
            &settings_item,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;
    TrayIconBuilder::with_id(TRAY_ID)
        // テンプレート画像にすると、メニューバーの色 (ライト・ダーク) に合わせてmacOSが色を付ける
        .icon_templated(tauri::include_image!("icons/tray.png"))
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id.as_ref() {
            MENU_OPEN => window::show_main_window(app),
            MENU_SETTINGS => window::show_settings_window(app),
            MENU_QUIT => app.exit(0),
            _ => {}
        })
        .build(app)?;
    Ok(MenuItems {
        open,
        settings: settings_item,
        quit,
    })
}

/// メニューの項目の名前と、設定画面のウィンドウの題を、選ばれた言語にする
pub fn apply_language(app: &tauri::AppHandle, settings: &Settings) {
    let language = settings.language;
    if let Some(window) = app.get_webview_window(SETTINGS_WINDOW) {
        // 題を変えられなくても、設定画面は使える
        let _ = window.set_title(language.settings_title());
    }
    let Some(state) = app.try_state::<AppState>() else {
        return;
    };
    let _ = state.menu.open.set_text(language.open_label());
    let _ = state.menu.settings.set_text(language.settings_label());
    let _ = state.menu.quit.set_text(language.quit_label());
}

pub fn apply_shortcut(app: &tauri::AppHandle, settings: &Settings) {
    // 表記を変えられなくても、ホットキーそのものは動く
    let _ = app
        .state::<AppState>()
        .menu
        .open
        .set_accelerator(Some(settings.shortcut.as_str()));
}

pub fn apply_icon(app: &tauri::AppHandle, settings: &Settings) {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        // 切り替えられなくても、ホットキーでは開ける
        let _ = tray.set_visible(settings.show_tray_icon);
    }
}

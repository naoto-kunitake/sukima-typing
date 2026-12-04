use tauri::{LogicalPosition, LogicalSize, Manager, PhysicalPosition};

use crate::placement::{self, Area};
use crate::settings::{Display, Position, Settings};
use crate::{AppState, current_settings, store_settings};

pub const MAIN_WINDOW: &str = "main";
pub const SETTINGS_WINDOW: &str = "settings";

/// 画面側は、Rust側からのイベントを受ける機能を許可されていない。閉じたことは、この名前のDOMのイベントで伝える
const HIDDEN_SCRIPT: &str = "window.dispatchEvent(new Event('sukima:hidden'))";
/// 開いたことを、タイピングのウィンドウへ伝える
const SHOWN_SCRIPT: &str = "window.dispatchEvent(new Event('sukima:shown'))";
/// 設定が変わったことを、開いたままのタイピングのウィンドウへ伝える
const SETTINGS_SCRIPT: &str = "window.dispatchEvent(new Event('sukima:settings'))";

fn target_monitor(app: &tauri::AppHandle, display: Display) -> Option<tauri::Monitor> {
    let at_pointer = match display {
        Display::Pointer => app
            .cursor_position()
            .ok()
            .and_then(|point| app.monitor_from_point(point.x, point.y).ok().flatten()),
        Display::Primary => None,
    };
    at_pointer.or_else(|| app.primary_monitor().ok().flatten())
}

fn is_on_screen(app: &tauri::AppHandle, position: Position) -> bool {
    let Ok(monitors) = app.available_monitors() else {
        return true;
    };
    let areas: Vec<Area> = monitors
        .iter()
        .map(|monitor| {
            let scale = monitor.scale_factor();
            let origin = monitor.position().to_logical::<f64>(scale);
            let size = monitor.size().to_logical::<f64>(scale);
            Area {
                x: origin.x,
                y: origin.y,
                width: size.width,
                height: size.height,
            }
        })
        .collect();
    // ディスプレイの一覧を取れないときは、覚えた位置をそのまま使う
    areas.is_empty() || placement::contains(&areas, position.x, position.y)
}

pub fn place_main_window(app: &tauri::AppHandle, settings: &Settings) {
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    let (width, height) = settings.window_dimensions();
    // 大きさや位置を変えられなくても、開くことはできる。失敗で起動を止めない
    let _ = window.set_size(LogicalSize::new(width, height));
    // 位置を覚えたディスプレイが外されていると、ウィンドウが画面の外に出て見えなくなる
    if let Some(position) = settings.window_position
        && is_on_screen(app, position)
    {
        let _ = window.set_position(LogicalPosition::new(position.x, position.y));
        return;
    }
    let Some(monitor) = target_monitor(app, settings.display) else {
        let _ = window.center();
        return;
    };
    let scale = monitor.scale_factor();
    let area = Area {
        x: f64::from(monitor.position().x),
        y: f64::from(monitor.position().y),
        width: f64::from(monitor.size().width),
        height: f64::from(monitor.size().height),
    };
    let (x, y) = placement::origin(
        area,
        (width * scale, height * scale),
        settings.window_placement,
    );
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

/// Dockに出すかどうかを切り替える。出さないときは、補助のアプリとして動かす
pub fn apply_dock_icon(app: &tauri::AppHandle, settings: &Settings) {
    #[cfg(target_os = "macos")]
    {
        let policy = if settings.show_dock_icon {
            tauri::ActivationPolicy::Regular
        } else {
            tauri::ActivationPolicy::Accessory
        };
        // 切り替えられなくても、ホットキーとメニューバーからは使える
        let _ = app.set_activation_policy(policy);
    }
}

pub fn is_visible(app: &tauri::AppHandle, label: &str) -> bool {
    app.get_webview_window(label)
        .and_then(|window| window.is_visible().ok())
        .unwrap_or(false)
}

pub fn show_main_window(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    // 開いたままのウィンドウを置き直すと、利用者が見ている前で位置が飛ぶ
    if !is_visible(app, MAIN_WINDOW) {
        place_main_window(app, &current_settings(app));
        let _ = window.eval(SHOWN_SCRIPT);
    }
    // 表示に失敗しても、常駐は続ける。次にホットキーを押せば、もう一度試せる
    let _ = window.show();
    let _ = window.set_focus();
}

pub fn show_settings_window(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window(SETTINGS_WINDOW) else {
        return;
    };
    let _ = window.show();
    let _ = window.set_focus();
}

/// 利用者が動かした後の位置を覚える。動かしていなければ何もしない
fn remember_position(app: &tauri::AppHandle, window: &tauri::WebviewWindow) {
    let origin = app
        .state::<AppState>()
        .drag_origin
        .lock()
        .ok()
        .and_then(|mut origin| origin.take());
    let (Some(origin), Ok(position), Ok(scale)) =
        (origin, window.outer_position(), window.scale_factor())
    else {
        return;
    };
    // クリックしただけでもドラッグは始まる。位置が変わっていなければ、動かしたことにしない
    if position == origin {
        return;
    }
    let logical = position.to_logical::<f64>(scale);
    let next = Settings {
        window_position: Some(Position {
            x: logical.x,
            y: logical.y,
        }),
        ..current_settings(app)
    };
    // 位置を保存できなくても、閉じる操作は続ける
    let _ = store_settings(app, &next);
}

pub fn hide_main_window(app: &tauri::AppHandle, returns_focus: bool) {
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    remember_position(app, &window);
    // 隠すのに失敗しても、入力は受け付け続ける。もう一度操作すれば、もう一度試せる
    let _ = window.hide();
    let _ = window.eval(HIDDEN_SCRIPT);
    // アプリごと隠すと、macOSが直前に使っていたアプリを前面に戻し、キー入力がそこへ届く。
    // 設定画面が出ているときに隠すと、設定画面も消える
    #[cfg(target_os = "macos")]
    if returns_focus && !is_visible(app, SETTINGS_WINDOW) {
        let _ = app.hide();
    }
}

pub fn notify_settings_changed(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        // 伝えられなくても、次に開いたときに読み直す
        let _ = window.eval(SETTINGS_SCRIPT);
    }
}

pub fn remember_drag_origin(app: &tauri::AppHandle, window: &tauri::WebviewWindow) {
    let state = app.state::<AppState>();
    let Ok(mut origin) = state.drag_origin.lock() else {
        return;
    };
    // 開いている間に2回ドラッグしても、最初の位置と比べる。2回めで上書きすると、1回めの移動を見落とす
    if origin.is_none() {
        *origin = window.outer_position().ok();
    }
}

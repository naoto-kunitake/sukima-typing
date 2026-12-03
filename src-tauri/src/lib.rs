use tauri::Manager;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

const MAIN_WINDOW: &str = "main";

fn show_window(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    // 表示に失敗しても、常駐は続ける。次にホットキーを押せば、もう一度試せる
    let _ = window.show();
    let _ = window.set_focus();
}

#[tauri::command]
fn hide_window(app: tauri::AppHandle, window: tauri::WebviewWindow) {
    // 隠すのに失敗しても、入力は受け付け続ける。もう一度Escを押せば、もう一度試せる
    let _ = window.hide();
    // アプリごと隠すと、macOSが直前に使っていたアプリを前面に戻し、キー入力がそこへ届く
    #[cfg(target_os = "macos")]
    let _ = app.hide();
}

pub fn run() {
    let shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::Space);

    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, pressed, event| {
                    if pressed == &shortcut && event.state() == ShortcutState::Pressed {
                        show_window(app);
                    }
                })
                .build(),
        )
        .setup(move |app| {
            // 既定のままだと、Dockにアイコンが常に出る
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            app.global_shortcut().register(shortcut)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Focused(false) = event {
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![hide_window])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

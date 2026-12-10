use std::fs;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

pub const DEFAULT_SHORTCUT: &str = "Control+Alt+Space";

const PERCENT_MAX: u8 = 100;
const WINDOW_WIDTH_RANGE: (u16, u16) = (240, 1200);
const WINDOW_HEIGHT_RANGE: (u16, u16) = (100, 600);

/// 設定ファイルに書く名前を、画面側の型 (src/settings-model.ts) と同じcamelCaseにそろえた選択肢を作る
macro_rules! choice {
    ($name:ident { $($variant:ident),+ $(,)? }) => {
        #[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
        #[serde(rename_all = "camelCase")]
        pub enum $name {
            $($variant),+
        }
    };
}

choice!(Language { En, Ja });
choice!(WordList {
    Common,
    Programming,
    Japanese
});
choice!(WordLength {
    Short,
    Medium,
    Long,
    Any
});
choice!(Mix {
    Off,
    Few,
    Some,
    Many
});
choice!(MissBehavior { Stop, Advance });
choice!(RestartKey { Tab, Enter, Off });
choice!(Theme {
    Dark,
    Light,
    System
});
choice!(TextSize {
    Small,
    Medium,
    Large
});
choice!(CursorStyle {
    Underline,
    Box,
    Block
});
choice!(DoneStyle { Dim, Faint, Hidden });
choice!(WindowSize {
    Small,
    Medium,
    Large,
    Custom
});
choice!(FontWeight {
    Light,
    Regular,
    Bold
});
choice!(LetterSpacing {
    Normal,
    Wide,
    Wider
});
choice!(CursorPosition { Center, Left });
choice!(VisibleWords { All, Two, One });
choice!(StatsPosition { Bottom, Top });
choice!(Display { Pointer, Primary });
choice!(WindowPlacement {
    Top,
    Center,
    Bottom
});
choice!(SpeedUnit {
    WordsPerMinute,
    KeysPerMinute
});

impl Language {
    pub fn settings_title(self) -> &'static str {
        match self {
            Language::En => "Sukima Typing Settings",
            Language::Ja => "すきまタイピングの設定",
        }
    }

    pub fn open_label(self) -> &'static str {
        match self {
            Language::En => "Open Sukima Typing",
            Language::Ja => "すきまタイピングを開く",
        }
    }

    pub fn settings_label(self) -> &'static str {
        match self {
            Language::En => "Settings…",
            Language::Ja => "設定…",
        }
    }

    pub fn quit_label(self) -> &'static str {
        match self {
            Language::En => "Quit Sukima Typing",
            Language::Ja => "すきまタイピングを終了",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Position {
    pub x: f64,
    pub y: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub shortcut: String,
    pub language: Language,

    pub word_list: WordList,
    pub word_length: WordLength,
    pub capital_mix: Mix,
    pub number_mix: Mix,
    pub symbol_mix: Mix,
    pub show_kana: bool,
    pub show_romaji: bool,

    pub miss_behavior: MissBehavior,
    pub restart_key: RestartKey,
    pub skip_spaces: bool,
    pub show_miss: bool,
    pub shake_on_miss: bool,
    pub key_sound: bool,
    pub miss_sound: bool,
    /// 0から100
    pub sound_volume: u8,

    pub theme: Theme,
    pub text_size: TextSize,
    pub cursor_style: CursorStyle,
    pub done_style: DoneStyle,
    pub smooth_motion: bool,
    pub font_weight: FontWeight,
    pub letter_spacing: LetterSpacing,
    pub cursor_position: CursorPosition,
    pub visible_words: VisibleWords,
    pub open_animation: bool,

    pub window_size: WindowSize,
    /// `window_size`が`Custom`のときの大きさ
    pub window_width: u16,
    pub window_height: u16,
    pub display: Display,
    pub window_placement: WindowPlacement,
    /// 利用者がドラッグで決めた位置。`None`のときは`display`と`window_placement`から決める
    pub window_position: Option<Position>,
    pub hide_on_blur: bool,
    pub keep_session: bool,

    pub show_keystrokes: bool,
    pub show_speed: bool,
    pub speed_unit: SpeedUnit,
    pub show_accuracy: bool,
    pub show_time: bool,
    pub show_misses: bool,
    pub show_words: bool,
    pub stats_position: StatsPosition,

    pub show_tray_icon: bool,
    pub show_dock_icon: bool,
    pub launch_at_login: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            shortcut: DEFAULT_SHORTCUT.to_string(),
            language: Language::En,
            word_list: WordList::Common,
            word_length: WordLength::Any,
            capital_mix: Mix::Off,
            number_mix: Mix::Off,
            symbol_mix: Mix::Off,
            show_kana: false,
            show_romaji: true,
            miss_behavior: MissBehavior::Stop,
            restart_key: RestartKey::Tab,
            skip_spaces: false,
            show_miss: true,
            shake_on_miss: false,
            key_sound: false,
            miss_sound: false,
            sound_volume: 50,
            theme: Theme::System,
            text_size: TextSize::Medium,
            cursor_style: CursorStyle::Underline,
            done_style: DoneStyle::Dim,
            smooth_motion: false,
            font_weight: FontWeight::Regular,
            letter_spacing: LetterSpacing::Normal,
            cursor_position: CursorPosition::Center,
            visible_words: VisibleWords::All,
            open_animation: false,
            window_size: WindowSize::Medium,
            window_width: 480,
            window_height: 180,
            display: Display::Pointer,
            window_placement: WindowPlacement::Center,
            window_position: None,
            hide_on_blur: true,
            keep_session: false,
            show_keystrokes: false,
            show_speed: false,
            speed_unit: SpeedUnit::WordsPerMinute,
            show_accuracy: false,
            show_time: false,
            show_misses: false,
            show_words: false,
            stats_position: StatsPosition::Bottom,
            show_tray_icon: true,
            show_dock_icon: false,
            launch_at_login: false,
        }
    }
}

impl Settings {
    pub fn window_dimensions(&self) -> (f64, f64) {
        match self.window_size {
            WindowSize::Small => (400.0, 150.0),
            WindowSize::Medium => (480.0, 180.0),
            WindowSize::Large => (640.0, 230.0),
            WindowSize::Custom => (f64::from(self.window_width), f64::from(self.window_height)),
        }
    }

    /// 設定ファイルは利用者が手で書き換えられるので、登録できない値を受け取っても動く形に直す
    pub fn normalized(mut self) -> Self {
        self.sound_volume = self.sound_volume.min(PERCENT_MAX);
        self.window_width = self
            .window_width
            .clamp(WINDOW_WIDTH_RANGE.0, WINDOW_WIDTH_RANGE.1);
        self.window_height = self
            .window_height
            .clamp(WINDOW_HEIGHT_RANGE.0, WINDOW_HEIGHT_RANGE.1);
        // 読めないホットキーのままだと、登録もメニューの表記もできない
        if self
            .shortcut
            .parse::<tauri_plugin_global_shortcut::Shortcut>()
            .is_err()
        {
            self.shortcut = DEFAULT_SHORTCUT.to_string();
        }
        self
    }
}

/// ファイルがない、または読めない内容のときは、既定の設定で動かす。
/// 言語がまだ決まっていないとき (初めての起動) は、`first_language`で始める
pub fn load(path: &Path, first_language: Language) -> Settings {
    let fallback = Settings {
        language: first_language,
        ..Settings::default()
    };
    let text = match fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return fallback,
        // 文字として読めないファイルも、中身があるので残す
        Err(_) => {
            keep_unreadable(path);
            return fallback;
        }
    };
    let Ok(mut value) = serde_json::from_str::<serde_json::Value>(&text) else {
        keep_unreadable(path);
        return fallback;
    };
    if let Some(object) = value.as_object_mut()
        && !object.contains_key("language")
        && let Ok(language) = serde_json::to_value(first_language)
    {
        object.insert("language".to_string(), language);
    }
    match serde_json::from_value::<Settings>(value) {
        Ok(settings) => settings.normalized(),
        Err(_) => {
            keep_unreadable(path);
            fallback
        }
    }
}

fn keep_unreadable(path: &Path) {
    // 既定の設定で始めると、次の保存で元のファイルが上書きされる。手で直せるように、別の名前で残す
    let _ = fs::copy(path, path.with_extension("json.bak"));
}

pub fn save(path: &Path, settings: &Settings) -> io::Result<()> {
    if let Some(directory) = path.parent() {
        fs::create_dir_all(directory)?;
    }
    let text = serde_json::to_string_pretty(settings).map_err(io::Error::other)?;
    // 直接書くと、書いている途中で終了したときに壊れたファイルが残る。別名で書いてから置き換える
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, text)?;
    fs::rename(temporary, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn 既定のホットキーはホットキーとして読める() {
        assert!(
            DEFAULT_SHORTCUT
                .parse::<tauri_plugin_global_shortcut::Shortcut>()
                .is_ok()
        );
    }

    #[test]
    fn 画面側が作る形のホットキーを読める() {
        for shortcut in [
            "Control+KeyY",
            "Alt+Shift+Digit1",
            "Control+Super+F5",
            "Control+Alt+Space",
        ] {
            assert!(
                shortcut
                    .parse::<tauri_plugin_global_shortcut::Shortcut>()
                    .is_ok(),
                "{shortcut}"
            );
        }
    }

    #[test]
    fn 音量を上限の中に収める() {
        let settings = Settings {
            sound_volume: 250,
            ..Settings::default()
        }
        .normalized();

        assert_eq!(settings.sound_volume, 100);
    }

    #[test]
    fn ウィンドウの幅と高さを範囲の中に収める() {
        let settings = Settings {
            window_width: 10,
            window_height: 5000,
            ..Settings::default()
        }
        .normalized();

        assert_eq!((settings.window_width, settings.window_height), (240, 600));
    }

    #[test]
    fn カスタムの大きさは幅と高さの欄から決まる() {
        let settings = Settings {
            window_size: WindowSize::Custom,
            window_width: 700,
            window_height: 200,
            ..Settings::default()
        };

        assert_eq!(settings.window_dimensions(), (700.0, 200.0));
    }

    #[test]
    fn 設定ファイルがないときは渡した言語で始める() {
        let path = std::env::temp_dir().join("sukima-typing-missing-settings.json");

        assert_eq!(load(&path, Language::Ja).language, Language::Ja);
    }

    #[test]
    fn 設定ファイルに言語があるときはその言語のままにする() {
        let path = std::env::temp_dir().join(format!(
            "sukima-typing-language-{}.json",
            std::process::id()
        ));
        fs::write(&path, r#"{"language":"en"}"#).unwrap();

        let loaded = load(&path, Language::Ja);
        let _ = fs::remove_file(&path);

        assert_eq!(loaded.language, Language::En);
    }

    #[test]
    fn 設定ファイルに言語がないときは渡した言語で補う() {
        let path = std::env::temp_dir().join(format!(
            "sukima-typing-no-language-{}.json",
            std::process::id()
        ));
        fs::write(&path, r#"{"showSpeed":true}"#).unwrap();

        let loaded = load(&path, Language::Ja);
        let _ = fs::remove_file(&path);

        assert_eq!((loaded.language, loaded.show_speed), (Language::Ja, true));
    }

    #[test]
    fn 読めないホットキーは既定に戻す() {
        let settings = Settings {
            shortcut: "foo".to_string(),
            ..Settings::default()
        }
        .normalized();

        assert_eq!(settings.shortcut, DEFAULT_SHORTCUT);
    }

    #[test]
    fn 空のホットキーは既定に戻す() {
        let settings = Settings {
            shortcut: "  ".to_string(),
            ..Settings::default()
        }
        .normalized();

        assert_eq!(settings.shortcut, DEFAULT_SHORTCUT);
    }

    #[test]
    fn 項目が欠けた設定ファイルは既定の値で補う() {
        let settings: Settings = serde_json::from_str(r#"{"showSpeed":true}"#).unwrap();

        assert!(settings.show_speed);
        assert_eq!(settings.window_size, WindowSize::Medium);
    }

    #[test]
    fn 保存した設定を読み戻せる() {
        let path =
            std::env::temp_dir().join(format!("sukima-typing-test-{}.json", std::process::id()));
        let settings = Settings {
            window_position: Some(Position { x: 10.0, y: 20.0 }),
            word_list: WordList::Programming,
            word_length: WordLength::Long,
            language: Language::Ja,
            speed_unit: SpeedUnit::KeysPerMinute,
            ..Settings::default()
        };

        save(&path, &settings).unwrap();
        let loaded = load(&path, Language::En);
        let _ = fs::remove_file(&path);

        assert_eq!(loaded, settings);
    }

    #[test]
    fn 読めない設定ファイルは既定の設定になる() {
        let path =
            std::env::temp_dir().join(format!("sukima-typing-broken-{}.json", std::process::id()));
        fs::write(&path, "{ not json").unwrap();

        let loaded = load(&path, Language::En);
        let _ = fs::remove_file(&path);
        let _ = fs::remove_file(path.with_extension("json.bak"));

        assert_eq!(loaded, Settings::default());
    }

    #[test]
    fn 文字として読めない設定ファイルも別の名前で残す() {
        let path =
            std::env::temp_dir().join(format!("sukima-typing-bytes-{}.json", std::process::id()));
        let backup = path.with_extension("json.bak");
        fs::write(&path, [0xff, 0xfe, 0x00]).unwrap();

        load(&path, Language::En);
        let kept = fs::read(&backup).ok();
        let _ = fs::remove_file(&path);
        let _ = fs::remove_file(&backup);

        assert_eq!(kept, Some(vec![0xff, 0xfe, 0x00]));
    }

    #[test]
    fn 読めない設定ファイルは別の名前で残す() {
        let path =
            std::env::temp_dir().join(format!("sukima-typing-kept-{}.json", std::process::id()));
        let backup = path.with_extension("json.bak");
        fs::write(&path, r#"{"theme":"unknown"}"#).unwrap();

        load(&path, Language::En);
        let kept = fs::read_to_string(&backup).ok();
        let _ = fs::remove_file(&path);
        let _ = fs::remove_file(&backup);

        assert_eq!(kept.as_deref(), Some(r#"{"theme":"unknown"}"#));
    }

    #[test]
    fn 既定の設定は画面側と共有する見本と一致する() {
        let shared: serde_json::Value =
            serde_json::from_str(include_str!("../../src/default-settings.json")).unwrap();

        assert_eq!(serde_json::to_value(Settings::default()).unwrap(), shared);
    }
}

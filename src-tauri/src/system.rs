use crate::settings::Language;

/// macOSの全体の設定から、1つの値を文字列で読む。読めなければ空の文字列を返す
fn read_global_default(key: &str) -> String {
    #[cfg(target_os = "macos")]
    let output = std::process::Command::new("defaults")
        .args(["read", "-g", key])
        .output()
        .map(|output| String::from_utf8_lossy(&output.stdout).into_owned())
        .unwrap_or_default();
    #[cfg(not(target_os = "macos"))]
    let output = String::new();
    output
}

/// `defaults read -g AppleLanguages`の出力から、macOSで最初に選ばれている言語を読む。日本語でなければ英語にする
fn language_from_apple_languages(output: &str) -> Language {
    let first = output
        .split(|character: char| !character.is_ascii_alphabetic() && character != '-')
        .find(|part| !part.is_empty());
    match first {
        Some(code) if code.starts_with("ja") => Language::Ja,
        _ => Language::En,
    }
}

/// `defaults read -g AppleAccentColor`の出力から、macOSで選ばれているアクセントカラーの名前を返す。
/// 青 (既定) を選んでいるときは値がなく、出力が空になる
fn accent_from_defaults(output: &str) -> &'static str {
    match output.trim() {
        "-1" => "graphite",
        "0" => "red",
        "1" => "orange",
        "2" => "yellow",
        "3" => "green",
        "5" => "purple",
        "6" => "pink",
        _ => "blue",
    }
}

/// macOSで最初に選ばれている言語を調べる。調べられなければ英語にする
pub fn detect_language() -> Language {
    language_from_apple_languages(&read_global_default("AppleLanguages"))
}

/// macOSで選ばれているアクセントカラーの名前。WebViewのアクセントカラーの指定は、利用者の選択に従わない
pub fn accent_color() -> &'static str {
    accent_from_defaults(&read_global_default("AppleAccentColor"))
}

/// 既定のブラウザで開く。開く先は、この関数を呼ぶ側が決まった値で渡す
pub fn open_url(url: &str) {
    // 開けなくても、設定画面は使える
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg(url).status();
}

/// Finderで、ファイルを選んだ状態で示す
pub fn reveal_in_finder(path: &std::path::Path) {
    // 示せなくても、設定画面は使える
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open")
        .arg("-R")
        .arg(path)
        .status();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn macosの最初の言語が日本語なら日本語にする() {
        let output = "(\n    \"ja-JP\",\n    \"en-JP\"\n)\n";

        assert_eq!(language_from_apple_languages(output), Language::Ja);
    }

    #[test]
    fn macosの最初の言語が日本語でなければ英語にする() {
        let output = "(\n    \"fr-FR\",\n    \"ja-JP\"\n)\n";

        assert_eq!(language_from_apple_languages(output), Language::En);
    }

    #[test]
    fn macosの言語を読めなかったときは英語にする() {
        assert_eq!(language_from_apple_languages(""), Language::En);
    }

    #[test]
    fn アクセントカラーの番号を名前にする() {
        assert_eq!(accent_from_defaults("1\n"), "orange");
        assert_eq!(accent_from_defaults("-1\n"), "graphite");
    }

    #[test]
    fn アクセントカラーの値がないときは青にする() {
        assert_eq!(accent_from_defaults(""), "blue");
    }
}

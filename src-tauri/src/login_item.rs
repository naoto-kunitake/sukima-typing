use std::fs;
use std::io;
use std::path::{Path, PathBuf};

fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

/// ログインしたときにこのアプリを起動するよう、macOSに頼む内容 (起動エージェントの定義)
fn definition(label: &str, executable: &Path) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>{label}</string>
	<key>ProgramArguments</key>
	<array>
		<string>{executable}</string>
	</array>
	<key>RunAtLoad</key>
	<true/>
</dict>
</plist>
"#,
        label = escape(label),
        executable = escape(&executable.to_string_lossy()),
    )
}

/// 実行ファイルが、置かれたアプリの中にあるかを返す。開発用の起動 (アプリの外の実行ファイル) や、
/// macOSが一時的な場所へ移して起動したとき (AppTranslocation) は、次のログインでその場所がなくなっている
pub fn is_installed(executable: &Path) -> bool {
    let text = executable.to_string_lossy();
    text.contains(".app/Contents/MacOS/") && !text.contains("/AppTranslocation/")
}

pub fn definition_path(agents_directory: &Path, label: &str) -> PathBuf {
    agents_directory.join(format!("{label}.plist"))
}

/// 定義のファイルを置くか、取り除く。置いた時点では起動せず、次のログインから働く
pub fn apply(
    agents_directory: &Path,
    label: &str,
    executable: &Path,
    is_enabled: bool,
) -> io::Result<()> {
    let path = definition_path(agents_directory, label);
    if !is_enabled {
        return match fs::remove_file(path) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
            _ => Ok(()),
        };
    }
    fs::create_dir_all(agents_directory)?;
    fs::write(path, definition(label, executable))
}

#[cfg(test)]
mod tests {
    use super::*;

    const LABEL: &str = "com.example.app";

    fn directory(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!("sukima-typing-{name}-{}", std::process::id()))
    }

    #[test]
    fn オンにすると実行ファイルの場所を書いた定義を置く() {
        let agents = directory("login-on");

        apply(
            &agents,
            LABEL,
            Path::new("/Applications/App.app/Contents/MacOS/app"),
            true,
        )
        .unwrap();
        let written = fs::read_to_string(definition_path(&agents, LABEL)).unwrap();
        let _ = fs::remove_dir_all(&agents);

        assert!(written.contains("<string>/Applications/App.app/Contents/MacOS/app</string>"));
        assert!(written.contains("<string>com.example.app</string>"));
    }

    #[test]
    fn 定義にログイン時に起動する指定を書く() {
        let agents = directory("login-run");

        apply(&agents, LABEL, Path::new("/app"), true).unwrap();
        let written = fs::read_to_string(definition_path(&agents, LABEL)).unwrap();
        let _ = fs::remove_dir_all(&agents);

        assert!(written.contains("<key>RunAtLoad</key>\n\t<true/>"));
    }

    #[test]
    fn 置き直すと実行ファイルの場所が新しくなる() {
        let agents = directory("login-moved");
        apply(&agents, LABEL, Path::new("/old/app"), true).unwrap();

        apply(&agents, LABEL, Path::new("/new/app"), true).unwrap();
        let written = fs::read_to_string(definition_path(&agents, LABEL)).unwrap();
        let _ = fs::remove_dir_all(&agents);

        assert!(written.contains("<string>/new/app</string>"));
        assert!(!written.contains("/old/app"));
    }

    #[test]
    fn アプリの中の実行ファイルは置かれたものと判定する() {
        assert!(is_installed(Path::new(
            "/Applications/Sukima Typing.app/Contents/MacOS/sukima-typing"
        )));
    }

    #[test]
    fn アプリの外の実行ファイルは置かれたものと判定しない() {
        assert!(!is_installed(Path::new(
            "/Users/someone/project/target/debug/sukima-typing"
        )));
    }

    #[test]
    fn 一時的な場所へ移されたアプリは置かれたものと判定しない() {
        assert!(!is_installed(Path::new(
            "/private/var/folders/ab/T/AppTranslocation/1234/d/Sukima Typing.app/Contents/MacOS/sukima-typing"
        )));
    }

    #[test]
    fn オフにすると定義を取り除く() {
        let agents = directory("login-off");
        apply(&agents, LABEL, Path::new("/app"), true).unwrap();

        apply(&agents, LABEL, Path::new("/app"), false).unwrap();
        let exists = definition_path(&agents, LABEL).exists();
        let _ = fs::remove_dir_all(&agents);

        assert!(!exists);
    }

    #[test]
    fn 定義がないときにオフにしても失敗しない() {
        let agents = directory("login-none");

        assert!(apply(&agents, LABEL, Path::new("/app"), false).is_ok());
    }

    #[test]
    fn 場所に含まれる記号をXMLとして書ける形にする() {
        let agents = directory("login-escape");

        apply(&agents, LABEL, Path::new("/A & B/<app>"), true).unwrap();
        let written = fs::read_to_string(definition_path(&agents, LABEL)).unwrap();
        let _ = fs::remove_dir_all(&agents);

        assert!(written.contains("<string>/A &amp; B/&lt;app&gt;</string>"));
    }
}

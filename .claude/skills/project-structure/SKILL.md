---
name: project-structure
description: ディレクトリ構成、依存の向き、画面側とRust側の分担、ファイルの置き場所の規約。ファイルを作る・移す・分けるときと、構造のレビューの判断基準。
when_to_use: src/やsrc-tauri/にファイルを作る・移す・名前を変えるとき。「どこに置くか」「画面側とRust側のどちらでやるか」のような判断が出たとき。
paths:
  - "src/**"
  - "src-tauri/**"
---

# project-structure

小さなアプリなので、層を作らない。ファイルが増えて置き場所に迷うようになった時点で、ディレクトリに分ける。

## 構成

```
index.html          タイピングのウィンドウの骨組み
settings.html       設定画面の骨組み
src/                画面側 (TypeScriptとCSS)
  main.ts           タイピングのウィンドウの起動と配線
  settings.ts       設定画面の起動と配線。設定を読み、変更を保存し、画面に反映する
  settings-dom.ts   設定画面の要素を、型を確かめて取り出す
  shortcut-recorder.ts ホットキーを記録するボタンの動き
  typing-view.ts    タイピングの表示。キーを受けて入力の状態を進め、画面に反映する。2つの画面が使う
  typing.ts         入力の状態と、その進め方。DOMにもTauriにも依存しない
  words.ts          英単語のリストと、長さでの絞り込み
  words-japanese.ts 日本語の単語・句・短い文のリスト (表記と読みの組)
  romaji.ts         かなをローマ字の綴りの候補に区切る処理と、ガイドに出す綴り。DOMにもTauriにも依存しない
  settings-model.ts 設定の型と既定値、ホットキーの表記の変換。DOMにもTauriにも依存しない
  default-settings.json 既定の設定の見本。Rust側と画面側のテストが読み、2つの既定がずれていないかを確かめる
  settings-messages.ts 設定画面の文言 (英語と日本語)
  sound.ts          打ったときとミスしたときの音
  styles.css        タイピングの表示のトークン (変数) とスタイル
  settings.css      設定画面のトークンとスタイル
src-tauri/          Rust側
  src/lib.rs        アプリの組み立て。プラグイン、起動の手順、ウィンドウのイベント
  src/commands.rs   画面側から呼べるコマンド
  src/window.rs     ウィンドウの表示と非表示、置き方、Dockへの出し方
  src/tray.rs       メニューバーのアイコンとメニュー
  src/system.rs     macOSの設定の読み取り (言語、アクセントカラー) と、ブラウザやFinderを開く操作
  src/settings.rs   設定の型、読み込みと保存
  src/login_item.rs ログイン時に開くための、macOSの起動エージェントの定義の出し入れ
  src/placement.rs  ディスプレイの中でウィンドウを置く位置の計算
  src/main.rs       起動だけ
  capabilities/     画面側に許可する機能
  tauri.conf.json   ウィンドウとアプリの設定
  Info.plist        macOSに渡す追加の設定 (言語ごとの表示名を持つこと)
  resources/        言語ごとの表示名
  app-icon.png      アプリのアイコンの元の画像。`pnpm tauri icon`で`icons/`を作り直す
  icons/            アプリのアイコンと、メニューバーのアイコン (tray.png)
```

## 画面側とRust側の分担

- Rust側が持つもの: ホットキー、ウィンドウの表示と非表示、フォーカスの扱い、常駐、設定の保存、macOSの設定の読み取り
- 画面側が持つもの: 入力の状態、キー入力の解釈、描画、設定画面の文言
- Rust側から画面側へ知らせるときは、決まった名前のDOMのイベント (`sukima:hidden`など) を使う。Tauriのイベントを受ける機能を、画面側に許可しない
- 画面側に許可する機能 (`capabilities`) は最小にする。OSに関わる操作はRust側のコマンドにして、画面側からは決まった操作だけを呼ぶ
- ホットキーの処理を画面側に置かない。画面側に登録の権限を渡すことになる

## 依存の向き

- `typing.ts`、`words.ts`、`romaji.ts`、`settings-model.ts`は、DOMにもTauriにも依存しない。`typing-view.ts`と、2つの画面の配線 (`main.ts`、`settings.ts`) がそれらを使う
- 画面に依存しない処理が増えたら、同じく何にも依存しないファイルに置く

## 置き場所の判断

- 新しいファイルは、まず`src/`の直下に置く。同じ種類のファイルが3つを超えたら、ディレクトリにまとめる
- 先回りでディレクトリを作らない
- Rust側は、責務 (ウィンドウ、メニューバー、コマンド、設定) ごとにモジュールへ分ける。`lib.rs`には、起動の手順と、モジュールをまたぐ状態だけを置く

## ファイル

- TypeScriptは`kebab-case.ts`。テストは対象の隣に`*.test.ts`
- Rustは`snake_case.rs`
- 1ファイル1つの主題。200〜400行を目安にし、超えたら責務の境界で分ける

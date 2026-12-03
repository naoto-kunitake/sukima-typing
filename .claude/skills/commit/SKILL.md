---
name: commit
description: 変更の中から1つの意味のまとまりをステージし、規則どおりのメッセージで1コミットを作る。
---

## 状況

- ブランチ: !`git branch --show-current`
- 状態: !`git status --short`
- ステージ済みの差分: !`git diff --cached --stat`
- 直近のコミット: !`git log --oneline -5`

## 手順

1. ブランチが`main`なら止め、作業ブランチを切るよう伝える
2. ステージが空なら、変更の中から1つの意味のまとまりだけを`git add`する。`git add -A`と`git commit -a`は使わない
3. 作者がGitHubのnoreplyアドレスであることを`git var GIT_AUTHOR_IDENT`で確かめる。違えば止めてオーナーに伝える
4. 次の規則でメッセージを作り、`git commit --trailer "Co-Authored-By: Claude <noreply@anthropic.com>" -F - <<'EOF'`の形で1回だけコミットする (`$(cat ...)`のコマンド置換は使わない。許可の自動判定から外れる)。直前のコミットの直し忘れは、push前なら`--amend`で足してよい。push済みのコミットはamendせず、新しいコミットを積む
5. `git log --oneline -1`で作ったコミットを示す

コードのレビューはコミットごとには行わない。pushの前に`/pr`がブランチ全体を1回点検する。

## メッセージの規則

- 1行目: `型: 要約`。型はfeat / fix / refactor / test / docs / style / chore / ci。範囲は付けない
- 要約: 対象 + 変化を1つだけ。日本語の言い切り (追加 / 変更 / 修正 / 外す / 揃える)、句点なし、全角50字以内。対象から書き始める。「修正」「調整」「対応」だけの要約、英語の動詞、WIPは書かない
- 本文: 「なぜ」だけ。退けた案とその理由、参照した基準、計測値。挙動が変わるなら1行、制約があれば1行。1文1行、2〜5行。差分の説明 (ファイル名・関数名の列挙)、経緯、感想、将来のTODOは書かない。理由が自明なら本文なし (feat / fixは原則あり)
- フッターにIssueを書かない。Co-Authored-Byは`--trailer`で付ける (settingsのattributionは`-F -`の形では効かない)

```
git commit --trailer "Co-Authored-By: Claude <noreply@anthropic.com>" -F - <<'EOF'
feat: フォーカスが外れたらウィンドウを閉じる

ほかのアプリに移った後もウィンドウが残ると、最前面に固定しているので作業の邪魔になる。
Escと同じく隠すだけにして、次に開いたときの表示を速く保つ。
EOF
```

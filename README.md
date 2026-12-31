# poin7s.com

Santa Naruse のポートフォリオ。GitHub Pages で配信する静的サイトです。公開記事は [pure-notes](https://github.com/santa-s4nt4/pure-notes) の `index.json` と Markdown から読み込みます。サイトに GitHub トークンは不要です。

## Pure での記事の書き方

タイトルの下に `## tag` または `## tags` を置き、各タグを角括弧で囲みます。

```md
# Morphing Identity
## tag
[client work]
[2023]-[2022]
[Human-Computer Interaction]
[engineering]

## Caption
ここから作品の説明です。
```

- タグ欄は分類、一覧の表示、関連記事の選定に使います。見出しとタグ行は記事本文に表示しません。画像、動画のURL、本文、次の見出しは空行がなくても残ります。
- 一覧は最終更新順です。分類用のタグを除いてジャンルなどを表示し、制作年を最後にまとめます。上の例では `2023 - 2022` と表示します。
- Related Pages は共通タグごとに記事を更新順で表示します。分類用の `[art work]`、`[client work]`、`[diy]` と、`[2022]` や `[3D]` など数字を含むタグは照合から除きます。対象の共通タグがなければこの欄は表示しません。
- タグ見出しがない記事では旧形式の `index.json` のタグを使います。通常の本文にある角括弧のリンクやコードはそのまま扱います。

| アイコン | ページ | 表示する記事 |
| --- | --- | --- |
| フリーハンド | [Art Work](https://poin7s.com/) | `[art work]` |
| 鞄 | [Client Work](https://poin7s.com/cw) | `[client work]` |
| ドリル | [DIY](https://poin7s.com/diy) | `[diy]` |
| キーボード | [Text](https://poin7s.com/text) | Art Work、Client Work、DIY のいずれのタグも付いていない記事 |
| 人 | [About](https://poin7s.com/about) | タイトルが `About` の最新の公開記事 |

About は各一覧と関連記事から除外します。先頭の `# About` は非表示になり、最初の見出しの `## 日本語名 / English Name` は2行で表示します。

組版に [Palt Typesetting](https://github.com/yamatoiizuka/palt-typesetting) を使い、日本語の単語の区切りや和文と欧文の間隔を調整します。本文の行高は自動折り返しで文字サイズの1.9倍、Pure で改行した位置では2.3倍です。空行を入れると段落の余白が付きます。

PC の一覧では、作品にマウスを合わせるかキーボードでフォーカスすると本文先頭の画像をプレビューします。記事では画像と単独行の YouTube・Vimeo の URL が掲載順に右側に並び、本文とは別にスクロールできます。スマートフォンではプレビューを表示せず、記事内の元の位置に画像・動画を表示します。

以前の `memorandum.html?tag=...` の絞り込みと `viewer.html?post=<記事ID>` は引き続き利用できます。取り下げ済み ID や旧形式の `?page=` では記事を表示しません。

[Pure の公開設定](https://github.com/santa-s4nt4/pure-editor/blob/main/docs/github-publishing.md)

## ローカルでの確認

`python3 tests/server.py` で [プレビュー](http://127.0.0.1:1421/) を起動できます。GitHub Pages と同様に `/cw` などの拡張子なしのパスに対応します。

テスト時はプレビューを終了し、次のコマンドを実行します。Playwright がローカルサーバーを起動し、公開データの取得をモックします。

```sh
npm install
npx playwright install chromium
npm test
```

インストール済みの Chrome を使う場合は `PURE_TEST_CHROME=1 npm test` でも実行できます。依存ライブラリ、フォント、アイコンの出典は [vendor/README.md](vendor/README.md) に記載しています。

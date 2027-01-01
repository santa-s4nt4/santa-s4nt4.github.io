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
- 一覧と Related Pages は制作年の降順です。期間の場合は左端の年を使い、同じ年では編集日時が新しい記事を先に表示します。制作年のない記事はその後に編集日時順で並びます。分類用のタグを除いてジャンルなどを表示し、制作年を最後にまとめます。上の例では `2023 - 2022` と表示します。
- Related Pages は共通タグごとに記事を表示します。分類用の `[art work]`、`[client work]`、`[diy]` と、`[2022]` や `[3D]` など数字を含むタグは照合から除きます。対象の共通タグがなければこの欄は表示しません。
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

PC の一覧では、作品にマウスを合わせるかキーボードでフォーカスすると最初の画像または動画のサムネイルをプレビューします。YouTube・Vimeo のサムネイルを取得できない場合は後続の画像を使います。About の顔写真も右側に表示します。記事では画像と単独行の YouTube・Vimeo の URL を本文右側のギャラリーに移し、左右交互に配置します。スマートフォンでは記事内の元の位置に画像・動画を表示します。どちらも青い額縁と掲載順の番号が付きます。

画像や、単独行の YouTube・Vimeo のリンクまたは埋め込みコードの次の行に `- 説明文` を書くと、リンクも含めて図番号の下に表示します。画像や動画自体が箇条書きの場合は、説明文を一段下げます。通常の箇条書きとして本文に残したいときは直前に空行を入れます。

```md
![](assets/photo.webp)
- Design: [作者名](https://example.com/)

https://vimeo.com/12345
- 展示風景
```

コードブロックは開始行のバッククォート3つに続けて `zsh` や `python` などを書くと、額縁の左下に言語名が付き、構文に応じて色が付きます。言語の指定がない場合や未対応の言語では、同じ淡い背景にプレーンテキストで表示します。長い行は枠内で折り返し、コピー時は元の改行を維持します。

本文の `[作品名]` が公開記事のタイトルと一意に一致する場合や、Pure の Markdown リンクが公開記事を指す場合は、その記事に直接移動できます。以前の `memorandum.html?tag=...` の絞り込みと `viewer.html?post=<記事ID>` は引き続き利用できます。該当記事がない一覧には `null` と表示します。取り下げ済み ID や旧形式の `?page=` では記事を表示しません。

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

# santa-s4nt4


## pure の公開記事

`pure-source.js` が公開リポジトリ `santa-s4nt4/pure-notes` の `index.json` と Markdown を読み込みます。
記事の取得元はこの公開リポジトリだけです。GitHub トークンや非公開ノートへの接続はありません。Scrapbox の API・プロキシ・本文変換は使用しません。

- 記事 URL: `viewer.html?post=<記事ID>`。旧 `?page=<タイトル>` は公開終了の案内だけを表示し、外部 API に接続しません。
- `[art work]` / `[client work]` は Works、その他の公開記事は Memorandum。任意のタグでも絞り込めます。
- 取り下げ済み ID は本文を表示しません。公開記事が0件の場合は空の一覧を表示します。
- About は pure でタイトルを `About` にして公開した記事を読み込みます（大文字・小文字は区別しません）。同名が複数なら最終更新の新しい記事を使います。About 記事は Works / Memorandum / 関連記事の一覧から除外します。未公開・取り下げ時は準備中の表示になります。
- Marked と DOMPurify は `vendor/` の固定バージョンを使用し、外部 CDN スクリプトには依存しません。

接続・公開操作: [pure の設定手順](https://github.com/santa-s4nt4/pure-editor/blob/main/docs/github-publishing.md)。

### 表示のテスト

`npm install` → `npx playwright install chromium` → `npm test`。
システム Chrome がある場合は `PURE_TEST_CHROME=1 npm test` でも実行できます。
テストはローカルサーバー上で外部 API をモックし、実際の記事を公開しません。

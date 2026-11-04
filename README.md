# santa-s4nt4


## pure の公開記事

`pure-source.js` が公開リポジトリ `santa-s4nt4/pure-notes` の `index.json` と Markdown を読み込みます。
GitHub トークンや非公開ノートへの接続はありません。既存の Scrapbox プロキシの表示も維持します。

- 記事 URL: `viewer.html?post=<記事ID>`（旧 Scrapbox は `?page=<タイトル>`）。
- `[art work]` / `[client work]` は Works、その他の公開記事は Memorandum。任意のタグでも絞り込めます。
- 取り下げ済み ID は本文を表示せず、同名の旧記事にもフォールバックしません。
- Marked と DOMPurify は `vendor/` の固定バージョンを使用し、外部 CDN スクリプトには依存しません。

接続・公開操作: [pure の設定手順](https://github.com/santa-s4nt4/pure-editor/blob/main/docs/github-publishing.md)。

### 表示のテスト

`npm install` → `npx playwright install chromium` → `npm test`。
システム Chrome がある場合は `PURE_TEST_CHROME=1 npm test` でも実行できます。
テストはローカルサーバー上で外部 API をモックし、実際の記事を公開しません。

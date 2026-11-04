const { test, expect } = require('@playwright/test');
const { createHash } = require('node:crypto');
test.beforeEach(async ({ page }) => {
  page.legacyRequests = [];
  await page.route(/https:\/\/(?:[^/]*scrapbox\.io|my-scrapbox-proxy\.santanaruse\.workers\.dev)\//, route => {
    page.legacyRequests.push(route.request().url()); return route.abort();
  });
});
test.afterEach(async ({ page }) => { expect(page.legacyRequests).toEqual([]); });
const id = 'a'.repeat(32), asset = `assets/${'b'.repeat(64)}.webp`;
const body = '# 公開された記事\n\n[tag]\n\n- 入れ子\n  - 続き\n\n- [x] 完了\n\n![画像](../' + asset + ')\n\nhttps://youtu.be/dQw4w9WgXcQ\n\n[外部](https://example.com)\n\n[会社文書](private.md)\n\n<img src=x onerror="window.attacked=1"><script>window.attacked=1</script>\n\n```html\n<script>code only</script>\n```';
const post = { id, title: '公開された記事', tags: ['tag'], excerpt: 'excerpt', updatedAt: 1790000000000, markdownPath: `posts/title..with-dots--${id}.md`, assets: [asset], contentHash: createHash('sha256').update(body).digest('hex'), revision: '11111111-1111-4111-8111-111111111111' };
async function sources(page, { articles = [post], pureFail = false } = {}) {
  await page.route('https://raw.githubusercontent.com/santa-s4nt4/pure-notes/**', route => {
    const url = route.request().url();
    if (pureFail) return route.fulfill({ status: 503, body: 'unavailable' });
    if (url.includes('/index.json')) return route.fulfill({ json: { version: 1, articles, states: {} } });
    if (url.includes('/posts/')) return route.fulfill({ contentType: 'text/plain', body });
    return route.fulfill({ status: 404, body: 'not found' });
  });
  await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ body: '<html></html>', contentType: 'text/html' }));
}
test('pure の公開記事だけを新しい順に表示し、任意のタグで絞り込める', async ({ page }) => {
  await sources(page, { articles: [{ ...post, id: 'c'.repeat(32), title: '以前の公開記事', tags: ['other'], updatedAt: post.updatedAt - 1000 }, post] }); await page.goto('/memorandum.html');
  await expect(page.locator('.log-title')).toHaveText(['公開された記事', '以前の公開記事']);
  await expect(page.getByRole('link', { name: /公開された記事/ })).toHaveAttribute('href', `viewer.html?post=${id}`);
  await page.getByRole('button', { name: 'tag', exact: true }).click();
  await expect(page.locator('.log-title')).toHaveText(['公開された記事']);
});
test('Markdown・タグ・画像・動画を安全に表示し、ローカルリンクは開かない', async ({ page }) => {
  await sources(page); await page.goto(`/viewer.html?post=${id}`);
  const content = page.locator('#main-content'); await expect(content.locator('h1')).toHaveText('公開された記事');
  await expect(content.locator('li li')).toHaveText('続き'); await expect(content.getByRole('checkbox')).toBeChecked();
  await expect(content.getByRole('checkbox')).toBeDisabled();
  await expect(content.locator('img')).toHaveAttribute('src', `https://raw.githubusercontent.com/santa-s4nt4/pure-notes/main/${asset}`);
  await expect(content.locator('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  await expect(content.getByRole('link', { name: 'tag', exact: true })).toHaveAttribute('href', 'memorandum.html?tag=tag');
  await expect(content.getByRole('link', { name: '外部' })).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(content.getByRole('link', { name: '会社文書' })).toHaveCount(0);
  await expect(content.locator('script, [onerror]')).toHaveCount(0); expect(await page.evaluate(() => window.attacked)).toBeUndefined();
  await expect(content.locator('pre code')).toContainText('<script>code only</script>');
});
test('取り下げ済み ID は本文を表示しない', async ({ page }) => {
  await sources(page, { articles: [] }); await page.goto(`/viewer.html?post=${id}`);
  await expect(page.locator('#main-content')).toContainText('取り下げられています'); await expect(page.locator('#main-content h1')).toHaveCount(0);
});
test('公開記事が0件なら Works と Memorandum に空の一覧を表示する', async ({ page }) => {
  await sources(page, { articles: [] });
  for (const path of ['/index.html', '/memorandum.html']) {
    await page.goto(path); await expect(page.getByText('公開された記事はまだありません。')).toBeVisible();
    await expect(page.locator('.work-row, .log-row')).toHaveCount(0);
  }
});
test('GitHub が停止した場合はエラーを表示し、別の情報源には接続しない', async ({ page }) => {
  await sources(page, { pureFail: true }); await page.goto('/memorandum.html');
  await expect(page.locator('#log-grid')).toContainText('記事の一覧を取得できませんでした');
});
test('旧記事の URL は公開終了を表示し、記事取得を行わない', async ({ page }) => {
  const requests = []; page.on('request', request => { if (request.url().includes('raw.githubusercontent.com')) requests.push(request.url()); });
  await page.goto('/viewer.html?page=以前の記事');
  await expect(page.locator('#loading')).toHaveText('この記事の公開は終了しました。');
  await expect(page.locator('#main-content')).toBeEmpty(); await expect(page.locator('.related-section')).toBeHidden();
  expect(requests).toEqual([]);
});
test('About は API を使わず保存済みのプロフィールを表示する', async ({ page }) => {
  const requests = []; page.on('request', request => { if (request.url().includes('raw.githubusercontent.com')) requests.push(request.url()); });
  await page.goto('/about.html');
  await expect(page.getByRole('heading', { name: '成瀬 陽太 / Santa NARUSE' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Education', exact: true })).toBeVisible();
  await expect(page.locator('#about-content')).toContainText('アーティスト / 映像作家。');
  await expect(page.locator('#about-content a[href*="viewer.html?page="]')).toHaveCount(0);
  expect(requests).toEqual([]);
});
test('関連記事はタグの一致と記事 ID で選び、同名の記事も残す', async ({ page }) => {
  await sources(page, { articles: [post, { ...post, id: 'c'.repeat(32) }, { ...post, id: 'd'.repeat(32), tags: ['tagged'] }] });
  await page.goto(`/viewer.html?post=${id}`);
  await expect(page.locator('#related-grid .log-title')).toHaveText(['公開された記事']);
  await expect(page.locator('#related-grid a')).toHaveAttribute('href', `viewer.html?post=${'c'.repeat(32)}`);
});
test('art work タグは Works に表示される', async ({ page }) => {
  await sources(page, { articles: [{ ...post, tags: ['art work'] }] }); await page.goto('/index.html');
  await expect(page.locator('.work-row h3')).toHaveText(['公開された記事']);
});

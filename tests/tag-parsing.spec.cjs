const { test, expect } = require('@playwright/test');

const root = 'https://raw.githubusercontent.com/santa-s4nt4/pure-notes/main/';
const first = `assets/${'a'.repeat(64)}.webp`;
const post = {
  id: '1'.repeat(32), title: 'Morphing Identity', tags: ['incorrect', '本文タグ'],
  markdownPath: 'posts/main.md', assets: [`assets/${'b'.repeat(64)}.webp`, first], updatedAt: 123456,
};

async function readArticle(page, markdown) {
  let requests = 0;
  await page.route(`${root}**`, route => {
    const url = route.request().url();
    if (url.includes('/index.json')) return route.fulfill({ json: { version: 1, articles: [post] } });
    if (url.includes('/posts/')) {
      requests++;
      return route.fulfill({ contentType: 'text/plain', body: markdown });
    }
    return route.abort();
  });
  await page.route(/https:\/\/(?:www\.youtube-nocookie\.com|player\.vimeo\.com)\//, route => route.abort());
  await page.setContent('<article id="main-content"></article>');
  for (const path of ['vendor/marked.js', 'vendor/dompurify.js', 'pure-source.js']) await page.addScriptTag({ path });
  const { item, article } = await page.evaluate(async () => {
    const [item] = await PureArticles.pages();
    return { item, article: await PureArticles.load(item.pureId) };
  });
  expect(requests).toBe(1);
  expect(article.tags).toEqual(item.tags);
  return item;
}

test('## tag のタグと年の組を抽出し、直後の画像・動画・本文を残す', async ({ page }) => {
  const item = await readArticle(page, [
    '# Morphing Identity', '## tag', '[client work]', '[2023]-[2022]', '[Human-Computer Interaction]', '[engineering]',
    `![](../${first})`, '[映像](https://youtu.be/ahKxwaJ3k_U)', 'https://vimeo.com/12345', '本文です。', '## Caption', '[本文タグ]',
  ].join('\n'));
  expect(item.tagLines).toEqual([['client work'], ['2023', '2022'], ['Human-Computer Interaction'], ['engineering']]);
  expect(item.tags).toEqual(item.tagLines.flat());
  expect(item.image).toBe(root + first);
  await expect(page.locator('h2')).toHaveText('Caption');
  await expect(page.locator('article')).not.toContainText('client work');
  await expect(page.locator('article')).toContainText('本文です。');
  await expect(page.locator('.pure-tag')).toHaveText('本文タグ');
  await expect(page.locator('img')).toHaveAttribute('src', root + first);
  await expect(page.locator('iframe')).toHaveCount(2);
});

test('複数形の ## tags に対応し、コード・通常のリンク・引用を保つ', async ({ page }) => {
  const item = await readArticle(page, [
    '# Title', '## tags', '', '- [diy] [2026]', '[外部](https://example.org/)', '', '~~~md', '## tag', '[code]', '~~~', '', '> ## tag', '> [quote]',
  ].join('\r\n'));
  expect(item.tags).toEqual(['diy', '2026']);
  await expect(page.locator('article > h2')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '外部' })).toHaveAttribute('href', 'https://example.org/');
  await expect(page.locator('pre code')).toContainText('## tag\n[code]');
  await expect(page.locator('blockquote')).toContainText('quote');
});

test('タグ見出しがない過去の記事では一覧のタグを使い、本文の [] を隠さない', async ({ page }) => {
  const item = await readArticle(page, '# Title\n[本文タグ]\n## Tagging\n[other]');
  expect(item.tags).toEqual(post.tags);
  await expect(page.locator('h2')).toHaveText('Tagging');
  await expect(page.locator('.pure-tag')).toHaveText(['本文タグ', 'other']);
});

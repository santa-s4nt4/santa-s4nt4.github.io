const { test, expect } = require('@playwright/test');

const root = 'https://raw.githubusercontent.com/santa-s4nt4/pure-notes/main/';
const photo = `assets/${'a'.repeat(64)}.webp`;
const cover = `![](../${photo})`;
const notes = [
  ['Art', '[art work]\n[2023]-[2022]\n[interactive art]', cover],
  ['Morphing Identity', '[client work]\n[2023]-[2022]\n[Human-Computer Interaction]\n[engineering]',
    `${cover}\nhttps://vimeo.com/12345\n## Credit\n本文\n${cover}\nhttps://youtu.be/ahKxwaJ3k_U\n${'続きです。'.repeat(500)}`],
  ['Making', '[DIY]\n[tools]', cover],
  ['Memo', '[technique]', 'メモの本文'],
  ['About', '', `${cover}\n## 成瀬 陽太 / Santa NARUSE\nプロフィール`],
];
const articles = notes.map(([title], i) => ({
  id: String(i).repeat(32), title, markdownPath: `posts/${i}.md`, assets: [photo], tags: [], updatedAt: 1000 - i,
}));

test.beforeEach(async ({ page }) => {
  await page.route(root + '**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('index.json')) return route.fulfill({ json: { version: 1, articles } });
    if (url.pathname.endsWith(photo)) return route.fulfill({ path: 'ogp.png', contentType: 'image/png' });
    const [title, tags, body] = notes[Number(url.pathname.match(/(\d)\.md$/)[1])];
    const metadata = tags ? `## tag\n${tags}\n` : '';
    return route.fulfill({ body: `# ${title}\n${metadata}${body}`, contentType: 'text/plain' });
  });
  await page.route(/https:\/\/(www.youtube-nocookie.com|player.vimeo.com)\//, route =>
    route.fulfill({ contentType: 'text/html', body: '' }));
});

test('5つのアイコンからカテゴリーとプロフィールに直接移動できる', async ({ page }) => {
  await page.goto('/');
  const nav = page.locator('.global-header');
  await expect(nav.locator('a')).toHaveCount(5);
  for (const [name, route, titles] of [
    ['Art Work', '/', ['Art']], ['Client Work', '/cw', ['Morphing Identity']],
    ['DIY', '/diy', ['Making']], ['Text', '/text', ['Making', 'Memo']], ['About', '/about'],
  ]) {
    const link = nav.getByRole('link', { name, exact: true });
    await link.click();
    await expect(page).toHaveURL(route);
    await expect(link).toHaveAttribute('aria-current', 'page');
    if (titles) await expect(page.locator('.entry-title')).toHaveText(titles);
    await expect(page.locator('body')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await expect(page.locator('main h2')).toContainText('成瀬 陽太');
  await expect(page.locator('main h1')).toBeHidden();
  await expect(page.locator('main img')).toBeVisible();
});

test('一覧で制作年とジャンルを表示し、PCではどの行でも同じ画像を表示する', async ({ page, isMobile }) => {
  await page.goto('/cw');
  const link = page.locator('.entry');
  await expect(link.locator('span')).toHaveText(['Human-Computer Interaction', 'engineering', '2023 - 2022']);
  const img = page.locator('#preview img');
  await expect(img).toHaveCount(0);
  for (const part of await link.locator('h3, span').all()) {
    await part.hover();
    if (isMobile) await expect(img).toHaveCount(0);
    else {
      await expect(img).toHaveAttribute('src', root + photo);
      await expect(page.locator('#cursor.large')).toBeVisible();
    }
  }
  await page.mouse.move(300, 12);
  await expect(img).toHaveCount(0);
  await link.locator('span').last().click();
  await expect(page.locator('article h1')).toHaveText('Morphing Identity');
  await expect(page.locator('article')).not.toContainText('engineering');
  await expect(page.locator('article h2')).toHaveText('Credit');
});

test('画像と動画に掲載順の番号を振り、画面幅に応じて独立スクロールと本文内表示を切り替える', async ({ page, isMobile }) => {
  await page.goto('/viewer.html?post=' + articles[1].id);
  const figures = page.locator('figure');
  await expect(figures.locator('figcaption')).toHaveText(['Fig. 1', 'Fig. 2', 'Fig. 3', 'Fig. 4']);
  await expect(figures.nth(1).locator('iframe')).toHaveAttribute('src', 'https://player.vimeo.com/video/12345');
  await expect(figures.nth(3).locator('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/ahKxwaJ3k_U');
  for (const compact of [isMobile, !isMobile, isMobile]) {
    await page.setViewportSize(compact ? { width: 390, height: 844 } : { width: 1200, height: 800 });
    const gallery = page.locator('.gallery');
    if (compact) {
      await expect(gallery).toHaveCount(0);
      await expect(page.locator('article h2, figcaption')).toHaveText(['Fig. 1', 'Fig. 2', 'Credit', 'Fig. 3', 'Fig. 4']);
    } else {
      await expect(gallery.locator('figure')).toHaveCount(4);
      await gallery.evaluate(node => node.scrollTop = 120);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await page.evaluate(() => window.scrollTo(0, 90));
      expect(await page.evaluate(() => window.scrollY)).toBe(90);
      expect(await gallery.evaluate(node => node.scrollTop)).toBe(120);
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await expect(page.locator('article iframe')).toHaveCount(2);
  }
});

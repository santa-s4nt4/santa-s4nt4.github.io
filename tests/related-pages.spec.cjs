const { test, expect } = require('@playwright/test');

const root = 'https://raw.githubusercontent.com/santa-s4nt4/pure-notes/main/';

async function openArticle(page, notes) {
  const articles = notes.map(([title], index) => ({
    id: index.toString(16).padStart(32, '0'), title, updatedAt: 1000 + index,
    markdownPath: `posts/${index}.md`, tags: ['index-only'], assets: [],
  }));
  await page.route(root + '**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/index.json')) return route.fulfill({ json: { version: 1, articles } });
    const index = articles.findIndex(article => path.endsWith('/' + article.markdownPath));
    if (index < 0) return route.abort();
    const [title, tags] = notes[index];
    return route.fulfill({ contentType: 'text/plain', body: `# ${title}\n## tag\n${tags}\n\n本文` });
  });
  await page.goto(`/viewer.html?post=${articles[0].id}`);
  await expect(page.locator('article h1')).toHaveText(notes[0][0]);
}

test('関連記事は分類用のタグを除き、本文のタグごとに新しい順で表示する', async ({ page }) => {
  await openArticle(page, [
    ['表示中', '[art work]\n[2023]-[2022]\n[Audio/Visual]'],
    ['映像作品A', '[art work]\n[Audio/Visual]'],
    ['同年の仕事', '[client work]\n[2022]'],
    ['映像作品B', '[diy]\n[audio/visual]'],
    ['分類のみ一致', '[art work]'],
    ['About', '[2022]\n[Audio/Visual]'],
  ]);
  const grid = page.locator('#related-grid');
  await expect(page.locator('.related-section')).toBeVisible();
  await expect(grid.locator('a')).toHaveCount(3);
  await expect(grid).toContainText(/2022\s*同年の仕事/, { useInnerText: true });
  await expect(grid).toContainText(/Audio\/Visual\s*映像作品B\s*映像作品A/, { useInnerText: true });
  await expect(grid).not.toContainText(/art work|2023|index-only/i);
});

test('art work、client work、diy 以外に一致するタグがなければ関連記事を表示しない', async ({ page }) => {
  await openArticle(page, [
    ['表示中', '[Art Work]\n[Client Work]\n[DIY]\n[固有のタグ]'],
    ['作品', '[art work]'],
    ['仕事', '[client work]'],
    ['制作', '[diy]'],
  ]);
  // Wait for the other notes to load before checking the initially hidden section.
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.related-section')).toBeHidden();
  await expect(page.locator('#related-grid a')).toHaveCount(0);
});

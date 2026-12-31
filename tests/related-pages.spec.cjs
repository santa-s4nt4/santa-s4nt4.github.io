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

test('関連記事は分類用タグと数字を含むタグを除き、共通タグごとに新しい順で表示する', async ({ page }) => {
  await openArticle(page, [
    ['表示中', '[art work]\n[2023]-[2022]\n[3D]\n[第２回]\n[Audio/Visual]\n[engineering]'],
    ['映像作品A', '[art work]\n[2022]\n[Audio/Visual]'],
    ['同年の仕事', '[client work]\n[2022]'],
    ['英数字のみ一致', '[3D]'],
    ['全角数字のみ一致', '[第２回]'],
    ['開発', '[client work]\n[engineering]'],
    ['映像作品B', '[diy]\n[audio/visual]'],
    ['分類のみ一致', '[art work]'],
    ['About', '[2022]\n[Audio/Visual]'],
  ]);
  const grid = page.locator('#related-grid');
  await expect(page.locator('.related-section')).toBeVisible();
  await expect(grid.locator('h3')).toHaveText(['Audio/Visual', 'engineering']);
  await expect(grid.locator('section').first().locator('a')).toHaveText(['映像作品A', '映像作品B']);
  await expect(grid.locator('section').last().locator('a')).toHaveText(['開発']);
  const spacing = await page.evaluate(() => {
    function measure(heading, body) {
      const title = document.querySelector(heading);
      const content = document.querySelector(body);
      return [
        getComputedStyle(title).fontWeight, getComputedStyle(content).fontWeight,
        getComputedStyle(content).lineHeight,
        content.getBoundingClientRect().top - title.getBoundingClientRect().bottom,
      ];
    }
    return [measure('article h1', 'article p'), measure('.related-section h2', '#related-grid h3')];
  });
  expect(spacing[1]).toEqual(spacing[0]);
});

test('分類用タグと数字を含むタグしか一致しない場合は関連記事を表示しない', async ({ page }) => {
  await openArticle(page, [
    ['表示中', '[Art Work]\n[Client Work]\n[DIY]\n[2022]\n[固有のタグ]'],
    ['作品', '[art work]'],
    ['仕事', '[client work]'],
    ['制作', '[diy]'],
    ['同年の作品', '[2022]'],
  ]);
  // Wait for the other notes to load before checking the initially hidden section.
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.related-section')).toBeHidden();
  await expect(page.locator('#related-grid a')).toHaveCount(0);
});

const { test, expect } = require('@playwright/test');

const root = 'https://raw.githubusercontent.com/santa-s4nt4/pure-notes/main/';
const photo = `assets/${'a'.repeat(64)}.webp`;
const cover = `![](../${photo})`;
const notes = [
  ['Art', '[art work]\n[2023]-[2022]\n[interactive art]', cover],
  ['Morphing Identity', '[client work]\n[2023]-[2022]\n[Human-Computer Interaction]\n[engineering]',
    `${cover}\nhttps://vimeo.com/12345\n## Credit\n本文\n${cover}\nhttps://youtu.be/ahKxwaJ3k_U\n${'続きです。'.repeat(500)}\n\n~~~zsh\necho hello\n~~~`],
  ['Making', '[DIY]\n[tools]', cover],
  ['制作記録', '[technique]\n[diy]', '制作の記録'],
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
    ['DIY', '/diy', ['Making', '制作記録']], ['Text', '/text', ['Memo']], ['About', '/about'],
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
  await expect(link.locator(':scope > span')).toHaveText(['Human-Computer Interaction', 'engineering', '2023 - 2022']);
  const img = page.locator('#preview img');
  await expect(img).toHaveCount(0);
  for (const part of await link.locator(':scope > h3, :scope > span').all()) {
    await part.hover();
    if (isMobile) await expect(img).toHaveCount(0);
    else {
      await expect(img).toHaveAttribute('src', root + photo);
      await expect(page.locator('#cursor.large')).toBeVisible();
    }
  }
  if (!isMobile) {
    await expect(img).toHaveCSS('opacity', '1');
    await img.evaluate(node => {
      node.addEventListener('transitionrun', event => {
        if (event.propertyName === 'opacity' && !node.classList.contains('visible')) {
          node.parentElement.dataset.fading = 'true';
        }
      });
    });
  }
  await page.mouse.move(300, 12);
  await expect(img).toHaveCount(0);
  if (!isMobile) await expect(page.locator('#preview')).toHaveAttribute('data-fading', 'true');
  await link.locator(':scope > span').last().click();
  await expect(page.locator('article h1')).toHaveText('Morphing Identity');
  await expect(page.locator('article')).not.toContainText('engineering');
  await expect(page.locator('article h2')).toHaveText('Credit');
});

test('全ページでアイコン・見出し・左下の著作権表記を揃え、画面幅に合わせて About の写真を配置する', async ({ page, isMobile }) => {
  let firstTitle;
  for (const [path, selector] of [
    ['/', '.entry-title'], ['/cw', '.entry-title'], ['/diy', '.entry-title'], ['/text', '.entry-title'],
    ['/memorandum.html', '.entry-title'], ['/viewer.html?post=' + articles[1].id, 'article h1'], ['/about', '#about-content h2'],
  ]) {
    await page.goto(path);
    const title = page.locator(selector).first();
    await expect(title).toBeVisible();
    const { x, y } = await title.boundingBox();
    firstTitle ??= { x, y };
    expect(x).toBeCloseTo(firstTitle.x, 0);
    expect(y).toBeCloseTo(firstTitle.y, 0);
    const icon = await page.locator('.global-header img').first().boundingBox();
    expect(icon.x + icon.width / 6).toBeCloseTo(x, 0);
    expect(await title.evaluate(node => getComputedStyle(node, '::after').content)).toBe('none');
    const footer = page.locator('footer.site-footer');
    await expect(footer).toHaveText(['© 2026 Santa Naruse']);
    await expect(footer).toBeVisible();
    await expect(footer).toHaveCSS('position', 'fixed');
    await expect(footer).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(footer).toHaveCSS('font-weight', '200');
    const bar = await footer.boundingBox();
    expect(bar.y + bar.height).toBeCloseTo(page.viewportSize().height, 0);
    expect(await footer.evaluate(node => {
      const text = document.createRange();
      text.selectNodeContents(node);
      return text.getBoundingClientRect().left;
    })).toBeCloseTo(x, 0);
    if (path === '/about') {
      const portrait = await page.locator('#about-content img').boundingBox();
      const area = await page.locator('.profile-portrait').boundingBox();
      const scale = isMobile ? 1 : .5;
      expect(portrait.width).toBeCloseTo(area.width * scale, 1);
      expect(portrait.height).toBeCloseTo(area.height * scale, 1);
      expect(portrait.y).toBeGreaterThan(icon.y + icon.height);
      if (isMobile) {
        expect(portrait.y + portrait.height).toBeLessThan(y);
      } else {
        const { width } = page.viewportSize();
        const name = await title.boundingBox();
        expect(portrait.x).toBeGreaterThan(name.x + name.width);
        expect(portrait.x + portrait.width / 2).toBeCloseTo(area.x + area.width / 2, 1);
        expect(portrait.x + portrait.width).toBeLessThanOrEqual(width);
      }
    }
  }
});

test('白い著作権欄は画面の下端に固定され、記事の最後まで読める', async ({ page }) => {
  await page.goto('/viewer.html?post=' + articles[1].id);
  const footer = page.locator('footer.site-footer');
  const code = page.locator('article pre code');
  await expect(footer).toHaveCSS('font-size', await code.evaluate(node => getComputedStyle(node).fontSize));
  const bar = await footer.boundingBox();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect((await footer.boundingBox()).y).toBeCloseTo(bar.y, 0);
  const last = await page.locator('.code-frame').boundingBox();
  expect(last.y + last.height).toBeLessThanOrEqual(bar.y);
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
      const positions = await figures.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().x));
      expect(new Set(positions).size).toBe(1);
    } else {
      await expect(gallery.locator('figure')).toHaveCount(4);
      await expect(gallery).toHaveCSS('border-left', '1px solid rgb(28, 27, 216)');
      // Keep horizontal swipes available for browser history while isolating vertical scrolling.
      await expect(gallery).toHaveCSS('overscroll-behavior-x', 'auto');
      await expect(gallery).toHaveCSS('overscroll-behavior-y', 'contain');
      expect(await gallery.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      const pane = await gallery.boundingBox();
      const footer = await page.locator('footer.site-footer').boundingBox();
      expect(pane.y + pane.height).toBeCloseTo(footer.y, 0);
      const [a, b, c, d] = await figures.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
      expect(a.x).toBe(c.x);
      expect(b.x).toBe(d.x);
      expect(a.right).toBeCloseTo(b.x, 0);
      expect(a.bottom).toBeLessThan(b.y);
      expect(b.bottom).toBeLessThan(c.y);
      await gallery.evaluate(node => node.scrollTop = 120);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await page.evaluate(() => window.scrollTo(0, 90));
      expect(await page.evaluate(() => window.scrollY)).toBe(90);
      expect(await gallery.evaluate(node => node.scrollTop)).toBe(120);
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await expect(figures.first().locator('.media-frame')).toHaveCSS('border-top', '1px solid rgb(28, 27, 216)');
    await expect(figures.last().locator('.media-frame')).toHaveCSS('border-bottom', '1px solid rgb(28, 27, 216)');
    await expect(page.locator('article iframe')).toHaveCount(2);
  }
});

test('Text だけ一覧の行間を半分にする', async ({ page, isMobile }) => {
  async function spacing(path) {
    await page.goto(path);
    await expect(page.locator('.entry').first()).toBeVisible();
    return page.locator('.entries').evaluate(node => {
      const style = getComputedStyle(node);
      const gap = parseFloat(style.rowGap);
      return { gap, pitch: parseFloat(style.gridAutoRows.match(/[\d.]+px/)?.[0]) + gap };
    });
  }
  const art = await spacing('/');
  const text = await spacing('/text');
  expect(text.gap).toBeCloseTo(art.gap / 2, 1);
  if (!isMobile) expect(text.pitch).toBeCloseTo(art.pitch / 2, 1);
});

const { test, expect } = require('@playwright/test');

const root = 'https://raw.githubusercontent.com/santa-s4nt4/pure-notes/main/';
const asset = `assets/${'a'.repeat(64)}.webp`;
const photo = `![](../${asset})`;
const youtube = 'https://youtu.be/ahKxwaJ3k_U?t=98';
const thumb = 'https://i.ytimg.com/vi/ahKxwaJ3k_U/';
const vimeo = 'https://i.vimeocdn.com/video/42_1280.jpg';
const endpoint = 'https://vimeo.com/api/oembed.json?**';
const png = { path: 'ogp.png', contentType: 'image/png' };

async function listing(page, entries) {
  const articles = entries.map((_, i) => ({
    id: String(i).repeat(32), title: '作品' + i, markdownPath: `posts/${i}.md`,
    tags: [], assets: [asset], updatedAt: 1000 - i,
  }));
  await page.route(root + '**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith(asset)) return route.fulfill(png);
    if (path.endsWith('index.json')) return route.fulfill({ json: { version: 1, articles } });
    const index = Number(/(\d)\.md$/.exec(path)[1]);
    return route.fulfill({ body: `# 作品${index}\n## tag\n[art work]\n${entries[index]}` });
  });
  await page.goto('/');
  await expect(page.locator('.entry')).toHaveCount(entries.length);
  return { links: page.locator('.entry'), preview: page.locator('#preview .visible') };
}

test('先頭のメディアを優先し、文中のリンクとコードを動画として扱わない', async ({ page, isMobile }) => {
  const requests = [];
  await page.route('https://i.ytimg.com/**', route => {
    requests.push(route.request().url());
    return route.fulfill(png);
  });
  const { links, preview } = await listing(page, [
    `本文\n${youtube}\n${photo}`, `${photo}\n${youtube}`,
    `参考 [映像](${youtube})\n\n~~~\n${youtube}\n~~~\n${photo}`,
  ]);
  expect(requests).toEqual([]);
  await links.first().hover();
  if (isMobile) {
    await expect(page.locator('#preview img')).toHaveCount(0);
    expect(requests).toEqual([]);
    return;
  }
  await expect(preview).toHaveAttribute('src', thumb + 'maxresdefault.jpg');
  for (const index of [1, 2]) {
    await links.nth(index).hover();
    await expect(preview).toHaveAttribute('src', root + asset);
  }
  expect(requests).toEqual([thumb + 'maxresdefault.jpg']);
});

test('Vimeoはフォーカス後に取得し、移動前の遅い応答は表示しない', async ({ page, isMobile }) => {
  const pending = [];
  await page.route(endpoint, route => { pending.push(route); });
  await page.route(vimeo, route => route.fulfill(png));
  const { links, preview } = await listing(page, [
    '- [映像](https://player.vimeo.com/video/42?h=ab12)', photo,
  ]);
  expect(pending).toHaveLength(0);
  await links.first().focus();
  if (isMobile) {
    await expect(page.locator('#preview img')).toHaveCount(0);
    expect(pending).toHaveLength(0);
    return;
  }
  await expect.poll(() => pending.length).toBe(1);
  expect(new URL(pending[0].request().url()).searchParams.get('url')).toBe('https://vimeo.com/42/ab12');
  await links.last().focus();
  await expect(preview).toHaveAttribute('src', root + asset);
  await pending[0].fulfill({ json: { thumbnail_url: vimeo } });
  await page.waitForLoadState('networkidle');
  await expect(preview).toHaveAttribute('src', root + asset);
  await links.first().focus();
  await expect(preview).toHaveAttribute('src', vimeo);
  expect(pending).toHaveLength(1);
});

test('動画のサムネイルが利用できないときはPCで次の写真をプレビューする', async ({ page, isMobile }) => {
  await page.route(endpoint, route => route.fulfill({ status: 404 }));
  await page.route('https://i.ytimg.com/**', route => route.abort());
  const { links, preview } = await listing(page, [
    `[映像](${youtube})\n${photo}`, `https://vimeo.com/42\n${photo}`,
  ]);
  for (const link of await links.all()) {
    await link.hover();
    if (isMobile) await expect(page.locator('#preview img')).toHaveCount(0);
    else await expect(preview).toHaveAttribute('src', root + asset);
  }
});

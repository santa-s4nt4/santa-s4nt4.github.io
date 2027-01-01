const { test, expect } = require('@playwright/test');

// Social crawlers must be able to read the original HTML without running the site.
test.use({ javaScriptEnabled: false });

test('全ページのアイコンと OGP は白地に黒い曲線と右端の青い点を使う', async ({ page, isMobile }) => {
  for (const path of ['/', '/cw', '/diy', '/text', '/about', '/memorandum.html', '/viewer.html']) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const icons = await page.locator('link[rel="icon"]').evaluateAll(links =>
      links.map(link => new URL(link.href).pathname));
    expect(icons, path).toEqual(expect.arrayContaining(['/favicon.svg', '/favicon.ico']));
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /^\/?apple-touch-icon\.png(?:\?|$)/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /^https:\/\/poin7s\.com\/ogp\.png(?:\?|$)/);
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', /黒い曲線.*青い点/);
  }

  const assets = isMobile ? [['/apple-touch-icon.png', 180, 180]]
    : [['/favicon.svg', 180, 180], ['/favicon.ico', 48, 48], ['/ogp.png', 1200, 630]];
  for (const [src, width, height] of assets) {
    const result = await page.evaluate(async ({ src, width, height }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const ctx = new OffscreenCanvas(width, height).getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const pixels = ctx.getImageData(0, 0, width, height).data;
      let black = 0, blue = 0, leftmostBlue = width;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] !== 255) continue;
        if (pixels[i] === 0 && pixels[i + 1] === 0 && pixels[i + 2] === 0) black++;
        if (pixels[i] === 28 && pixels[i + 1] === 27 && pixels[i + 2] === 216) {
          blue++;
          leftmostBlue = Math.min(leftmostBlue, (i / 4) % width);
        }
      }
      return { size: [img.naturalWidth, img.naturalHeight], corner: Array.from(pixels.slice(0, 4)), black, blue, leftmostBlue };
    }, { src, width, height });
    if (src.endsWith('.png')) expect(result.size).toEqual([width, height]);
    expect(result.corner, src).toEqual([255, 255, 255, 255]);
    expect(result.black, src).toBeGreaterThan(result.blue);
    expect(result.blue, src).toBeGreaterThan(0);
    expect(result.leftmostBlue, src).toBeGreaterThan(width / 2);
  }
});

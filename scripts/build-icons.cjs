// Render the existing Material Symbols gesture path without changing the navigation icon.
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('@playwright/test');

const file = name => join(__dirname, '..', name);
const gesture = readFileSync(file('vendor/icons/gesture.svg'), 'utf8').match(/<path d="([^"]+)"/)[1];
const blue = readFileSync(file('style.css'), 'utf8').match(/--blue:\s*(#[\da-f]{6})/i)[1];
// Center the complete mark, including the blue dot at the end of the stroke.
// At tab size, reinforce the subpixel stroke and keep the dot legible.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="105 -880 800 800" width="48" height="48">
  <style>@media (max-width: 20px) { path { stroke: black; stroke-width: 16; } circle { r: 60px; } }</style>
  <rect x="105" y="-880" width="800" height="800" fill="white"/>
  <path fill="black" d="${gesture}"/>
  <circle cx="800" cy="-421" r="50" fill="${blue}"/>
</svg>
`;

// A single ICO directory points at the PNGs rendered at their native sizes.
function favicon(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((png, i) => {
    const entry = 6 + 16 * i;
    header[entry] = png.readUInt32BE(16);
    header[entry + 1] = png.readUInt32BE(20);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images]);
}

async function build() {
  const browser = await chromium.launch(process.env.PURE_TEST_CHROME ? { channel: 'chrome' } : {});
  try {
    const page = await browser.newPage();
    async function render(width, height = width, size = width) {
      await page.setViewportSize({ width, height });
      await page.setContent(`<!doctype html><style>
        body { margin: 0; background: white; display: grid; height: 100vh; place-items: center; }
        svg { width: ${size}px; height: ${size}px; }
      </style>${icon}`);
      return page.screenshot();
    }
    writeFileSync(file('favicon.svg'), icon);
    writeFileSync(file('favicon.ico'), favicon([await render(16), await render(32), await render(48)]));
    writeFileSync(file('apple-touch-icon.png'), await render(180));
    writeFileSync(file('ogp.png'), await render(1200, 630, 350));
  } finally {
    await browser.close();
  }
}

build().catch(error => { console.error(error); process.exitCode = 1; });

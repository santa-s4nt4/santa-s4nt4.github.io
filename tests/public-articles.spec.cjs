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
async function sources(page, { articles = [post], pureFail = false, markdown = body } = {}) {
  await page.route('https://raw.githubusercontent.com/santa-s4nt4/pure-notes/**', route => {
    const url = route.request().url();
    if (pureFail) return route.fulfill({ status: 503, body: 'unavailable' });
    if (url.includes('/index.json')) return route.fulfill({ json: { version: 1, articles, states: {} } });
    if (url.includes('/posts/')) {
      const content = typeof markdown === 'function' ? markdown(new URL(url).pathname) : markdown;
      return route.fulfill({ contentType: 'text/plain', body: content });
    }
    return route.fulfill({ status: 404, body: 'not found' });
  });
  await page.route(/^https:\/\/(?:www\.youtube-nocookie\.com|player\.vimeo\.com)\//, route =>
    route.fulfill({ body: '<html></html>', contentType: 'text/html' }));
}
test('年のない記事は編集順に並べ、旧タグボタンを表示せず URL のタグで絞り込める', async ({ page }) => {
  await sources(page, { articles: [{ ...post, id: 'c'.repeat(32), title: '以前の公開記事', tags: ['other'], updatedAt: post.updatedAt - 1000 }, post] }); await page.goto('/memorandum.html');
  await expect(page.locator('.log-title')).toHaveText(['公開された記事', '以前の公開記事']);
  await expect(page.getByRole('link', { name: /公開された記事/ })).toHaveAttribute('href', `viewer.html?post=${id}`);
  await expect(page.getByRole('button')).toHaveCount(0);
  await page.goto('/memorandum.html?tag=tag');
  await expect(page.locator('.log-title')).toHaveText(['公開された記事']);
  await page.goto('/memorandum.html?tag=Points.%20501-0406');
  await expect(page.locator('main')).toHaveText('null');
  await expect(page.locator('.filter-nav, button')).toHaveCount(0);
});
test('制作年は左端の年の降順、同年は最新の編集順、年のない記事は末尾に並べる', async ({ page }) => {
  const notes = [
    ['年なし', '[制作2026]', 9000],
    ['前年の旧稿', '[2024 – 2020]', 1000],
    ['範囲の左端', '[2022]-[2026]', 5000],
    ['最新年', '[2025]', 100],
    ['前年の新稿', '[2024]-[2021]', 2000],
    ['前年の同時刻', '[2024]', 1000],
  ];
  const articles = notes.map(([title, , updatedAt], i) => ({
    ...post, title, updatedAt, id: String(i).repeat(32), markdownPath: `posts/${i}.md`,
  })).reverse();
  await sources(page, {
    articles,
    markdown(path) {
      const [title, years] = notes[path.match(/(\d+)\.md$/)[1]];
      return `# ${title}\n## tag\n[art work]\n[3D]\n${years}\n\n本文`;
    },
  });
  await page.goto('/');
  await expect(page.locator('.entry-title')).toHaveText([
    '最新年', '前年の新稿', '前年の旧稿', '前年の同時刻', '範囲の左端', '年なし',
  ]);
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
test('公開済みの作品名とPureのファイル名は記事へ直接リンクし、動画は指定した開始位置を保つ', async ({ page }) => {
  const work = { ...post, id: 'f'.repeat(32), title: 'Points. 501-0406', markdownPath: 'posts/作品 1.md' };
  const markdown = '# 記事\n[Points. 501-0406]\n[作品](%E4%BD%9C%E5%93%81%201.md)\n[非公開](secret.md)\n[通常のタグ]\n\nhttps://www.youtube.com/live/ahKxwaJ3k_U?t=8053';
  await sources(page, { articles: [post, work], markdown });
  await page.goto(`/viewer.html?post=${id}`);
  const article = page.locator('#main-content');
  await expect(article.locator(`a[href="viewer.html?post=${work.id}"]`)).toHaveCount(2);
  await expect(article.getByRole('link', { name: '非公開' })).toHaveCount(0);
  await expect(article.getByRole('link', { name: '通常のタグ' })).toHaveAttribute('href', 'memorandum.html?tag=' + encodeURIComponent('通常のタグ'));
  await expect(article.locator('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/ahKxwaJ3k_U?start=8053');
});
test('画像に続く説明とリンクだけを図番号の下に移し、画面幅を変えても重複させない', async ({ page, isMobile }) => {
  const photo = `![](../${asset})`;
  await sources(page, { markdown: [
    '# 写真', photo, photo, '- Design: [作家](https://example.com/)', '',
    '本文', `- ${photo}`, '  - 図の解説', '', photo, '', '- 通常のリスト',
  ].join('\n') });
  await page.goto(`/viewer.html?post=${id}`);
  const figures = page.locator('figure');
  for (const mobile of [isMobile, !isMobile, isMobile]) {
    await page.setViewportSize({ width: mobile ? 390 : 1280, height: 820 });
    await expect(page.locator('.gallery')).toHaveCount(mobile ? 0 : 1);
    await expect(figures).toHaveCount(4);
    await expect(figures.locator('figcaption .frame-label')).toHaveText(['Fig. 1', 'Fig. 2', 'Fig. 3', 'Fig. 4']);
    const caption = figures.nth(1).locator('figcaption');
    await expect(caption.locator('li')).toHaveText('Design: 作家');
    await expect(caption.locator('a')).toHaveAttribute('href', 'https://example.com/');
    const label = await caption.locator('.frame-label').boundingBox();
    expect((await caption.locator('li').boundingBox()).y).toBeGreaterThan(label.y + label.height);
    await expect(figures.nth(2).locator('figcaption li')).toHaveText('図の解説');
    await expect(figures.locator('li')).toHaveCount(2);
    await expect(page.locator('article > ul > li').filter({ hasText: '通常のリスト' })).toBeVisible();
    await expect(page.getByText('Design:', { exact: true })).toHaveCount(1);
  }
});
test('YouTube・Vimeo の直下の説明だけを各動画の図番号に対応させる', async ({ page, isMobile }) => {
  await sources(page, { markdown: [
    '# 動画', 'https://youtu.be/ahKxwaJ3k_U', '- 撮影: [作家](https://example.com/)', '',
    '本文', '- [記録映像](https://player.vimeo.com/video/12345)', '  - 記録の解説', '',
    'https://www.youtube.com/embed/dQw4w9WgXcQ', '- 展示風景', '',
    'https://vimeo.com/67890', '', '- 空行後のリスト', '',
    '文中の[参照](https://youtu.be/ahKxwaJ3k_U)', '- 本文のリスト',
  ].join('\n') });
  await page.goto(`/viewer.html?post=${id}`);
  const figures = page.locator('figure');
  for (const mobile of [isMobile, !isMobile, isMobile]) {
    await page.setViewportSize({ width: mobile ? 390 : 1280, height: 820 });
    await expect(page.locator('.gallery')).toHaveCount(mobile ? 0 : 1);
    await expect(figures.locator('iframe')).toHaveCount(4);
    await expect(figures.locator('figcaption .frame-label')).toHaveText(['Fig. 1', 'Fig. 2', 'Fig. 3', 'Fig. 4']);
    for (const [index, text] of ['撮影: 作家', '記録の解説', '展示風景'].entries()) {
      await expect(figures.nth(index).locator('figcaption li')).toHaveText(text);
    }
    await expect(figures.last().locator('figcaption li')).toHaveCount(0);
    await expect(figures.first().locator('figcaption a')).toHaveAttribute('href', 'https://example.com/');
    await expect(page.getByRole('link', { name: '作家' })).toHaveCount(1);
    await expect(page.getByRole('link', { name: '参照' })).toHaveAttribute('href', 'https://youtu.be/ahKxwaJ3k_U');
    await expect(page.locator('article > ul > li').filter({ hasText: 'リスト' })).toHaveText(['空行後のリスト', '本文のリスト']);
  }
});
test('貼り付けた埋め込みは許可された動画だけを再構築し、説明と開始位置を保持する', async ({ page }) => {
  await sources(page, { markdown: [
    '# 映像',
    '<iframe width="640" src="https://www.youtube-nocookie.com/embed/ahKxwaJ3k_U?si=foo&amp;start=42" onload="window.attacked=1"></iframe>',
    '- 記録映像', '',
    '<div style="position:relative"><iframe src="https://player.vimeo.com/video/12345?h=abcd" allowfullscreen></iframe></div><script src="https://player.vimeo.com/api/player.js"></script>',
    '- メイキング', '',
    '<iframe src="https://example.com/embed/ahKxwaJ3k_U"></iframe>', '',
    '~~~html', '<iframe src="https://player.vimeo.com/video/67890"></iframe>', '~~~',
  ].join('\n') });
  await page.goto(`/viewer.html?post=${id}`);
  const frames = page.locator('article iframe');
  await expect(frames).toHaveCount(2);
  await expect(frames.first()).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/ahKxwaJ3k_U?start=42');
  await expect(frames.last()).toHaveAttribute('src', 'https://player.vimeo.com/video/12345?h=abcd');
  await expect(page.locator('figcaption li')).toHaveText(['記録映像', 'メイキング']);
  await expect(page.locator('iframe[onload], article script')).toHaveCount(0);
  await expect(page.locator('pre code')).toContainText('https://player.vimeo.com/video/67890');
});
test('コードブロックは指定言語を額縁に表示し、長い行は本文より小さい等幅文字で折り返す', async ({ page }) => {
  const long = 'abcdefgh'.repeat(55);
  await sources(page, { markdown: [
    '# コード', '本文', '~~~python', long, '~~~', '',
    '- 動作例', '  ~~~zsh', '  echo hello', '  ~~~', '', '~~~', 'plain', '~~~',
  ].join('\n') });
  await page.goto(`/viewer.html?post=${id}`);
  const blocks = page.locator('.code-frame');
  await expect(blocks.locator('.frame-label')).toHaveText(['python', 'zsh', 'code']);
  await expect(blocks.first()).toHaveCSS('border-left', '1px solid rgb(28, 27, 216)');
  await expect(blocks.first().locator('code')).toHaveText(long);
  await expect(page.locator('figure, .gallery')).toHaveCount(0);
  const code = blocks.first().locator('code');
  await expect(code).toHaveCSS('font-family', /^"Noto Sans Mono"/);
  await expect(code).toHaveCSS('font-weight', '200');
  expect(await code.evaluate(async node => {
    await document.fonts.ready;
    const pre = node.parentElement;
    return (await document.fonts.load('200 12px "Noto Sans Mono"')).length > 0 &&
      parseFloat(getComputedStyle(node).fontSize) < parseFloat(getComputedStyle(node.closest('article')).fontSize) &&
      pre.scrollWidth <= pre.clientWidth && pre.clientHeight > parseFloat(getComputedStyle(pre).lineHeight) * 2;
  })).toBe(true);
});
test('コードは淡い背景で構文を色分けし、コピー用の原文とインラインコードを保つ', async ({ page }) => {
  const python = `def render():\n    return '<img src=x onerror="window.attacked=1">'`;
  const zsh = 'echo "$HOME" # path';
  await sources(page, { markdown: [
    '# コード', '本文の `echo`', '', '~~~python', python, '~~~', '',
    '~~~zsh', zsh, '~~~', '', '~~~unknown-xyz', '<text> & value', '~~~',
  ].join('\n') });
  await page.goto(`/viewer.html?post=${id}`);
  const frames = page.locator('.code-frame');
  await expect(frames.locator('.frame-label')).toHaveText(['python', 'zsh', 'unknown-xyz']);
  const background = await frames.first().evaluate(node => getComputedStyle(node).backgroundColor);
  expect(['rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)']).not.toContain(background);
  const blocks = frames.locator('pre code');
  for (const [index, source] of [python, zsh].entries()) {
    const block = blocks.nth(index);
    await expect.poll(() => block.locator('span').evaluateAll(tokens =>
      new Set(tokens.map(token => getComputedStyle(token).color)).size)).toBeGreaterThan(1);
    await expect(block).toHaveJSProperty('textContent', source + '\n');
  }
  await expect(blocks.last()).toHaveJSProperty('textContent', '<text> & value\n');
  await expect(page.locator('article p code')).toHaveText('echo');
  await expect(page.locator('article p code *, pre img, pre [onerror]')).toHaveCount(0);
  await expect(blocks.last().locator('*')).toHaveCount(0);
  expect(await page.evaluate(() => window.attacked)).toBeUndefined();
});
test('空行がなくても日付と字下げした箇条書きの階層を About と記事で分ける', async ({ page }) => {
  const markdown = '# About\n2026.4 - Current\n- Creative\n2025.4 - 2026.3\n- Researcher\n  - Project\n    - Role\n  Parent continuation\n2024\n1. First\n2. Second\n2023\n- [x] Done\n\n```md\n- literal\nnot a list continuation\n```';
  await sources(page, { articles: [{ ...post, title: 'About' }], markdown });
  for (const [path, selector] of [['/about.html', '#about-content'], [`/viewer.html?post=${id}`, '#main-content']]) {
    await page.goto(path);
    const content = page.locator(selector);
    await expect(content.locator('h1')).toHaveText('About');
    await expect(content.locator(':scope > p')).toHaveText(['2026.4 - Current', '2025.4 - 2026.3', '2024', '2023']);
    await expect(content.locator('li')).toHaveCount(7);
    await expect(content.locator('li').filter({ hasText: /^Creative$/ })).toHaveCount(1);
    await expect(content.locator('li li').first()).toHaveText(/^Project\s+Role\s*$/);
    await expect(content.locator('li li li')).toHaveText('Role');
    await expect(content.locator('li li').filter({ hasText: 'Parent continuation' })).toHaveCount(0);
    await expect(content.locator(':scope > ul > li').filter({ hasText: 'Researcher' })).toContainText('Parent continuation');
    await expect(content.locator(':scope > ol > li')).toHaveText(['First', 'Second']);
    await expect(content.getByRole('checkbox')).toBeChecked();
    await expect(content.locator('pre code')).toHaveText('- literal\nnot a list continuation\n');
  }
});
test('取り下げ済み ID は本文を表示しない', async ({ page }) => {
  await sources(page, { articles: [] }); await page.goto(`/viewer.html?post=${id}`);
  await expect(page.locator('#main-content')).toContainText('取り下げられています'); await expect(page.locator('#main-content h1')).toHaveCount(0);
});
test('外部リンク・URL・タグは通常時に薄く表示し、ホバーすると不透明になる', async ({ page }) => {
  await sources(page, { articles: [{ ...post, title: 'About' }], markdown: '# About\n\n[外部](https://example.com)\n\nhttps://example.net/path\n\n[tag]' });
  for (const [path, selector] of [['/about.html', '#about-content'], [`/viewer.html?post=${id}`, '#main-content']]) {
    await page.goto(path);
    const content = page.locator(selector);
    await expect(content.locator('a.external-link')).toHaveCount(2);
    for (const link of await content.locator('a').all()) {
      await expect(link).toHaveCSS('opacity', '0.6');
      await link.hover();
      await expect(link).toHaveCSS('opacity', '1');
      await page.mouse.move(0, 0);
      await expect(link).toHaveCSS('opacity', '0.6');
    }
    await expect(content.locator('a.external-link').first()).toHaveCSS('text-decoration-line', 'underline');
  }
});
test('公開記事が0件なら全一覧で null を表示する', async ({ page }) => {
  await sources(page, { articles: [] });
  for (const path of ['/', '/cw', '/diy', '/text', '/memorandum.html']) {
    await page.goto(path); await expect(page.locator('main')).toHaveText('null');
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
test('About は pure の公開記事から Markdown と画像を表示する', async ({ page }) => {
  await sources(page, { articles: [{ ...post, title: ' About ' }] }); await page.goto('/about.html');
  const content = page.locator('#about-content');
  await expect(content.locator('h1')).toHaveText('公開された記事');
  await expect(content.locator('img')).toHaveAttribute('src', `https://raw.githubusercontent.com/santa-s4nt4/pure-notes/main/${asset}`);
  await expect(content.locator('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  await expect(page).toHaveTitle('About - Santa NARUSE');
});
test('About は未公開・取り下げ時に準備中、取得失敗時にエラーを表示する', async ({ page }) => {
  await sources(page, { articles: [] }); await page.goto('/about.html');
  await expect(page.locator('#about-content')).toHaveText('プロフィールは準備中です。');
  await page.unroute('https://raw.githubusercontent.com/santa-s4nt4/pure-notes/**');
  await sources(page, { pureFail: true }); await page.reload();
  await expect(page.locator('#about-content')).toContainText('プロフィールを取得できませんでした');
});
test('同名の About は最終更新の新しい記事を使い、一覧と関連記事には表示しない', async ({ page }) => {
  const requests = []; page.on('request', request => { if (request.url().includes('/posts/')) requests.push(request.url()); });
  const oldAbout = { ...post, id: 'c'.repeat(32), title: 'ABOUT', updatedAt: post.updatedAt - 1000, markdownPath: 'posts/old-about.md' };
  const newAbout = { ...post, id: 'd'.repeat(32), title: 'About', markdownPath: 'posts/new-about.md' };
  await sources(page, { articles: [oldAbout, post, newAbout] }); await page.goto('/about.html');
  await expect(page.locator('#about-content h1')).toBeVisible();
  expect(requests).toHaveLength(1); expect(requests[0]).toContain('/posts/new-about.md');
  await page.goto('/memorandum.html'); await expect(page.locator('.log-title')).toHaveText(['公開された記事']);
  await page.goto(`/viewer.html?post=${id}`); await expect(page.locator('#main-content h1')).toBeVisible();
  await expect(page.locator('.related-section')).toBeHidden();
});
test('関連記事はタグの一致と記事 ID で選び、同名の記事も残す', async ({ page }) => {
  await sources(page, { articles: [post, { ...post, id: 'c'.repeat(32) }, { ...post, id: 'd'.repeat(32), tags: ['tagged'] }] });
  await page.goto(`/viewer.html?post=${id}`);
  await expect(page.locator('#related-grid .log-title')).toHaveText(['公開された記事']);
  await expect(page.locator('#related-grid a')).toHaveAttribute('href', `viewer.html?post=${'c'.repeat(32)}`);
});
test('組版で自動折り返しと手動改行の行高を分け、箇条書きを関連記事に揃える', async ({ page }) => {
  const first = '音と映像を組み合わせた作品を展示しています。'.repeat(3);
  const second = '会場はStudio Aです。';
  const markdown = [
    '# 作品紹介', '## tag', '[展示]', first, second, '',
    '- 制作', '  - 撮影', '', 'コードは `音と映像2025` です。',
  ].join('\n');
  await sources(page, { markdown, articles: [post, { ...post, id: 'b'.repeat(32), title: '関連記事' }] });
  await page.goto(`/viewer.html?post=${id}`);
  const paragraph = page.locator('article > p').first();
  await expect(page.locator('#related-grid a')).toBeVisible();
  await expect(paragraph).toHaveText(first + '\n' + second, { useInnerText: true });
  await expect(paragraph.locator('wbr').first()).toBeAttached();
  await expect(paragraph.locator('.typesetting-thin-space').first()).toBeAttached();
  await expect(page.locator('article code .typesetting-wrapper')).toHaveCount(0);
  const lines = await paragraph.evaluate(async node => {
    await document.fonts.ready;
    const [before, after] = node.querySelectorAll(':scope > .typesetting-wrapper');
    const tops = [...new Set(Array.from(before.getClientRects(), rect => rect.top))];
    const font = parseFloat(getComputedStyle(node).fontSize);
    return {
      wrap: (tops[1] - tops[0]) / font,
      manual: (after.getBoundingClientRect().top - tops.at(-1)) / font,
      tracking: parseFloat(getComputedStyle(before).letterSpacing) / font,
    };
  });
  expect(lines.wrap).toBeCloseTo(1.9, 1);
  expect(lines.manual).toBeCloseTo(2.3, 1);
  expect(lines.tracking).toBeCloseTo(.1, 2);
  const firstItem = await page.locator('article li .typesetting-wrapper').first().boundingBox();
  const related = await page.locator('#related-grid a').boundingBox();
  expect(firstItem.x).toBeCloseTo(related.x, 1);
});
test('art work タグは Works に表示される', async ({ page }) => {
  await sources(page, { articles: [{ ...post, tags: ['art work'] }] }); await page.goto('/index.html');
  await expect(page.locator('.work-row h3')).toHaveText(['公開された記事']);
});

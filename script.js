'use strict';

const section = document.body.dataset.section;
const params = new URLSearchParams(location.search);
const navigation = [
  ['art', '/', 'gesture', 'Art Work'],
  ['cw', '/cw', 'work', 'Client Work'],
  ['diy', '/diy', 'tools_power_drill', 'DIY'],
  ['text', '/text', 'keyboard', 'Text'],
  ['about', '/about', 'falling', 'About'],
];

function setupNavigation() {
  const nav = document.querySelector('.global-header nav');
  for (const [key, href, icon, label] of navigation) {
    const link = document.createElement('a');
    link.href = href;
    link.title = label;
    if (section === key) link.setAttribute('aria-current', 'page');
    const image = new Image();
    image.src = `vendor/icons/${icon}.svg?v=2`;
    image.alt = label;
    link.append(image);
    nav.append(link);
  }
}

function setupCursor() {
  const cursor = document.createElement('div');
  cursor.id = 'cursor';
  cursor.hidden = true;
  document.body.append(cursor);
  const hide = () => { cursor.hidden = true; };
  document.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return hide();
    cursor.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
    cursor.classList.toggle('large', !!event.target.closest('a, button'));
    cursor.hidden = false;
  });
  document.documentElement.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
}

const category = { art: 'art work', cw: 'client work', diy: 'diy' };
const categoryTags = new Set(Object.values(category));
const tagKey = tag => tag.trim().toLowerCase();
const hasTag = (page, tag) => page.tags.some(value => tagKey(value) === tagKey(tag));

// Typeset only literal text. Keep the sanitized markup, links, media slots and
// event handlers intact, including when the gallery moves on a resize.
const typesetter = window.Typesetter && new Typesetter({ wrapLatin: false, thinSpaceWidth: '0.15em' });
function typeset(root) {
  if (!typesetter) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.data.trim() || /^https?:\/\//i.test(node.data.trim())) continue;
    if (!node.parentElement.closest('pre, code, .frame-label, [hidden], .typesetting-wrapper')) nodes.push(node);
  }
  const template = document.createElement('template');
  for (const node of nodes) {
    template.content.textContent = node.data;
    typesetter.renderToElements(template);
    if (template.content.textContent === node.data) node.replaceWith(template.content);
  }
}

function typesetArticle(root) {
  typeset(root);
  // A Markdown line break starts a new authored line. Breaks inserted by
  // the browser within the line should keep the tighter body leading.
  for (const br of root.querySelectorAll('p br, li br')) {
    if (br.previousElementSibling?.matches('.media-slot, figure') ||
        br.nextElementSibling?.matches('.media-slot, figure')) continue;
    const gap = document.createElement('span');
    gap.className = 'line-gap';
    gap.setAttribute('aria-hidden', 'true');
    br.after(gap);
  }
}

const yearTag = /^\d{4}(?:\s*[-–—]\s*\d{4})?$/;
function firstYear(page) {
  // Pure preserves the author's tag order for both [2023]-[2022] and [2023-2022].
  const year = page.tags.find(tag => yearTag.test(tag));
  return year ? Number.parseInt(year, 10) : -1;
}

async function sortedPages() {
  return (await PureArticles.pages()).sort((a, b) =>
    firstYear(b) - firstYear(a) || b.updated - a.updated || a.pureId.localeCompare(b.pureId));
}

// Keep descriptive tags in the author's order, and put dates on the last line.
function details(page) {
  const labels = new Set();
  const years = new Set();
  for (const line of page.tagLines) {
    const dates = [];
    for (const tag of line) {
      if (categoryTags.has(tagKey(tag))) continue;
      if (yearTag.test(tag)) dates.push(tag.replace(/\s*[-–—]\s*/, ' - '));
      else labels.add(tag);
    }
    if (dates.length) years.add(dates.join(' - '));
  }
  return [...labels, ...years];
}

function setupPreview(container) {
  const preview = document.getElementById('preview');
  const available = matchMedia('(min-width: 769px) and (hover: hover) and (pointer: fine)');
  const thumbnails = new Map();
  function vimeoThumbnail(url) {
    if (!thumbnails.has(url)) {
      const endpoint = 'https://vimeo.com/api/oembed.json?url=' + encodeURIComponent(url) + '&width=1280';
      const request = fetch(endpoint, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000) })
        .then(response => response.ok ? response.json() : null)
        .then(data => {
          const src = data?.thumbnail_url;
          return /^https:\/\/i\.vimeocdn\.com\//i.test(src) ? src : '';
        }).catch(() => '');
      thumbnails.set(url, request);
    }
    return thumbnails.get(url);
  }
  let current, active;
  async function show(link) {
    if (active === link) return;
    active = link;
    if (current) {
      // Let the old image finish fading even when the pointer moves directly
      // to another work. No animation is queued with reduced motion enabled.
      const previous = current;
      current = null;
      previous.onload = previous.onerror = null;
      previous.classList.remove('visible');
      Promise.allSettled(previous.getAnimations().map(animation => animation.finished))
        .then(() => previous.remove());
    }
    if (!link) return;
    const { youtube, vimeo, image: fallback } = link.dataset;
    if (!youtube && !vimeo && !fallback) return;
    const image = new Image();
    current = image;
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    const sources = [];
    if (youtube) {
      const base = `https://i.ytimg.com/vi/${youtube}/`;
      sources.push(base + 'maxresdefault.jpg', base + 'hqdefault.jpg');
    } else if (vimeo) {
      const src = await vimeoThumbnail(vimeo);
      if (image !== current) return;
      if (src) sources.push(src);
    }
    if (fallback) sources.push(fallback);
    if (!sources.length) return;
    function nextSource() {
      if (sources.length) image.src = sources.shift();
      else image.remove();
    }
    image.onload = () => {
      // YouTube sometimes serves a decodable 120 × 90 placeholder on a 404.
      if (youtube && image.src !== fallback && image.naturalWidth === 120 && image.naturalHeight === 90) nextSource();
      else image.classList.add('visible');
    };
    image.onerror = nextSource;
    nextSource();
    preview.append(image);
  }
  function update() {
    show(available.matches ? container.querySelector('a:hover, a:focus-visible') : null);
  }
  for (const event of ['pointerover', 'pointerout', 'focusin', 'focusout']) {
    container.addEventListener(event, update);
  }
  available.addEventListener('change', update);
}

function entry(page) {
  const link = document.createElement('a');
  link.className = section === 'text' ? 'entry log-row' : 'entry work-row';
  link.href = PureArticles.href(page);
  if (page.image) link.dataset.image = page.image;
  if (page.previewVideo?.youtubeId) link.dataset.youtube = page.previewVideo.youtubeId;
  if (page.previewVideo?.vimeoURL) link.dataset.vimeo = page.previewVideo.vimeoURL;
  const title = document.createElement('h3');
  title.className = 'entry-title';
  if (section === 'text') title.classList.add('log-title');
  title.textContent = page.title;
  link.append(title);
  for (const value of details(page)) {
    const label = document.createElement('span');
    label.textContent = value;
    link.append(label);
  }
  return link;
}

async function loadIndex() {
  const container = document.querySelector('.entries');
  try {
    const tag = params.get('tag')?.trim();
    const pages = await sortedPages();
    const listing = pages.filter(page => {
      if (tag && !hasTag(page, tag)) return false;
      return section === 'text'
        ? !page.tags.some(value => categoryTags.has(tagKey(value)))
        : hasTag(page, category[section]);
    });
    if (!listing.length) {
      container.textContent = 'null';
      return;
    }
    setupPreview(container);
    container.replaceChildren(...listing.map(entry));
    typeset(container);
  } catch (error) {
    console.error(error);
    container.textContent = '記事の一覧を取得できませんでした。時間をおいて再読み込みしてください。';
  }
}

async function loadProfile() {
  await PureArticles.loadAbout();
  const profile = document.getElementById('about-content');
  const heading = profile.querySelector('h1');
  if (heading?.textContent.trim().toLowerCase() === 'about') heading.hidden = true;
  const name = profile.querySelector('h2');
  const portrait = name?.previousElementSibling;
  if (portrait?.matches('p:has(> img:only-child)') && !portrait.textContent.trim()) {
    portrait.classList.add('profile-portrait');
  }
  if (name && !name.children.length) {
    const parts = name.textContent.split(/\s+\/\s+/);
    if (parts.length === 2) name.replaceChildren(parts[0], document.createElement('br'), parts[1]);
  }
  typesetArticle(profile);
}

function frameLabel(text) {
  const label = document.createElement('span');
  label.className = 'frame-label';
  label.textContent = text;
  return label;
}

function highlightCode(code, language) {
  if (!language || !window.Prism) return;
  const name = language.toLowerCase();
  const key = name === 'zsh' ? 'bash' : name === 'brightsign_script' ? 'brightscript' : name;
  if (!Object.hasOwn(Prism.languages, key)) return;
  let grammar = Prism.languages[key];
  if (typeof grammar !== 'object') return;
  if (grammar === Prism.languages.bash) {
    // Also cover command names outside Prism's built-in list and multi-word flags.
    grammar = {
      ...grammar,
      command: { pattern: /^[ \t]*[\w.][\w.+-]*(?=\s|$)/m, greedy: true },
      option: { pattern: /(^|\s)--[\w-]+(?=[=\s]|$)/, lookbehind: true },
    };
  }
  const source = code.textContent;
  try {
    const highlighted = DOMPurify.sanitize(Prism.highlight(source, grammar, key), {
      RETURN_DOM_FRAGMENT: true, ALLOWED_TAGS: ['span'], ALLOWED_ATTR: ['class'],
    });
    if (highlighted.textContent === source) code.replaceChildren(highlighted);
  } catch {
    // A malformed snippet should still be readable and copyable as plain text.
  }
}

function frameCode(article) {
  for (const pre of article.querySelectorAll('pre:has(> code)')) {
    const code = pre.querySelector('code');
    let language = [...code.classList].find(name => name.startsWith('language-'))?.slice(9);
    // Older Scrapbox imports put a script identifier on its own line
    // immediately before the unlabelled fence.
    const line = pre.previousElementSibling?.lastChild;
    if (!language && line?.nodeType === Node.TEXT_NODE && line.previousSibling?.nodeName === 'BR' &&
        /^[\w-]+_script$/i.test(line.data.trim())) {
      language = line.data.trim();
      line.previousSibling.remove();
      line.remove();
    }
    highlightCode(code, language);
    const frame = document.createElement('div');
    frame.className = 'code-frame';
    pre.replaceWith(frame);
    frame.append(pre, frameLabel(language || 'code'));
  }
}

// Each placeholder remembers the original reading position when the two
// independent desktop columns become one continuous article on a phone.
function arrangeMedia(article) {
  const media = [...article.querySelectorAll('img, .video-container')];
  if (!media.length) return;
  const gallery = document.createElement('section');
  gallery.className = 'gallery';
  gallery.setAttribute('aria-label', '画像・動画');
  gallery.tabIndex = 0;

  const items = media.map((element, index) => {
    const link = element.closest('a');
    const node = link && !link.textContent.trim() && link.childElementCount === 1 ? link : element;
    const next = node.nextElementSibling || node.parentElement.nextElementSibling;
    const slot = document.createElement('span');
    slot.className = 'media-slot';
    node.replaceWith(slot);
    const figure = document.createElement('figure');
    const frame = document.createElement('div');
    frame.className = 'media-frame';
    frame.append(node);
    const caption = document.createElement('figcaption');
    caption.append(frameLabel(`Fig. ${index + 1}`));
    if (next?.matches('ul.media-description') &&
        !next.querySelector('img, .video-container, input, pre')) {
      caption.append(next);
    }
    figure.append(frame, caption);
    return { slot, figure };
  });
  for (const block of article.querySelectorAll('p, li, ul, ol')) {
    if (!block.textContent.trim() && block.querySelector('.media-slot') && !block.querySelector('input')) {
      block.classList.add('media-only');
    }
  }
  const desktop = matchMedia('(min-width: 769px)');
  function layout() {
    if (desktop.matches) {
      for (const { figure } of items) gallery.append(figure);
      article.append(gallery);
    } else {
      for (const { slot, figure } of items) slot.after(figure);
      gallery.remove();
    }
  }
  layout();
  desktop.addEventListener('change', layout);
}

async function loadRelated(post) {
  if (post.title.trim().toLowerCase() === 'about') return;
  const tags = new Map();
  for (const tag of post.tags) {
    const key = tagKey(tag);
    if (key && !categoryTags.has(key) && !/\p{Nd}/u.test(key) && !tags.has(key)) tags.set(key, tag);
  }
  if (!tags.size) return;
  const pages = (await sortedPages()).filter(page => page.pureId !== post.id);
  const grid = document.getElementById('related-grid');
  for (const tag of tags.values()) {
    const matches = pages.filter(page => hasTag(page, tag));
    if (!matches.length) continue;
    const group = document.createElement('section');
    const heading = document.createElement('h3');
    heading.textContent = tag;
    group.append(heading);
    for (const page of matches) {
      const link = document.createElement('a');
      link.href = PureArticles.href(page);
      link.className = 'log-title';
      link.textContent = page.title;
      group.append(link);
    }
    grid.append(group);
  }
  grid.parentElement.hidden = !grid.childElementCount;
  typeset(grid);
}

async function loadViewer() {
  const id = params.get('post');
  const loading = document.getElementById('loading');
  const article = document.getElementById('main-content');
  if (!id) {
    loading.textContent = params.has('page') ? 'この記事の公開は終了しました。' : '記事を選択してください。';
    return;
  }
  try {
    const post = await PureArticles.load(id, article);
    if (!article.querySelector('h1')) {
      const title = document.createElement('h1');
      title.textContent = post.title;
      article.prepend(title);
    }
    frameCode(article);
    arrangeMedia(article);
    typesetArticle(article);
    loadRelated(post).catch(console.error);
  } catch (error) {
    article.textContent = error.message;
  } finally {
    loading.hidden = true;
  }
}

setupNavigation();
setupCursor();
if (section === 'viewer') loadViewer();
else if (section === 'about') loadProfile();
else loadIndex();

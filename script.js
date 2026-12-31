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
    if (!node.parentElement.closest('pre, code, figure, [hidden], .typesetting-wrapper')) nodes.push(node);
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

async function newestFirst() {
  return (await PureArticles.pages()).sort((a, b) => b.updated - a.updated || a.pureId.localeCompare(b.pureId));
}

// Keep descriptive tags in the author's order, and put dates on the last line.
function details(page) {
  const labels = new Set();
  const years = new Set();
  for (const line of page.tagLines) {
    const dates = [];
    for (const tag of line) {
      if (categoryTags.has(tagKey(tag))) continue;
      if (/^\d{4}(?:\s*[-–—]\s*\d{4})?$/.test(tag)) dates.push(tag.replace(/\s*[-–—]\s*/, ' - '));
      else labels.add(tag);
    }
    if (dates.length) years.add(dates.join(' - '));
  }
  return [...labels, ...years];
}

function setupPreview(container) {
  const preview = document.getElementById('preview');
  const available = matchMedia('(min-width: 769px) and (hover: hover) and (pointer: fine)');
  let current;
  function show(link) {
    const src = available.matches && link?.dataset.image;
    if (current && current.src === src) return;
    if (current) {
      // Let the old image finish fading even when the pointer moves directly
      // to another work. No animation is queued with reduced motion enabled.
      const previous = current;
      current = null;
      previous.onload = null;
      previous.classList.remove('visible');
      Promise.allSettled(previous.getAnimations().map(animation => animation.finished))
        .then(() => previous.remove());
    }
    if (!src) return;
    const image = new Image();
    current = image;
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.onload = () => image.classList.add('visible');
    image.onerror = () => image.remove();
    image.src = src;
    preview.append(image);
  }
  function update() {
    show(container.querySelector('a:hover, a:focus-visible'));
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
    const pages = await newestFirst();
    const listing = pages.filter(page => section === 'text'
      ? !page.tags.some(tag => categoryTags.has(tagKey(tag)))
      : hasTag(page, category[section]));
    setupPreview(container);
    const filters = document.querySelector('.filter-nav');
    function display(tag) {
      const filtered = tag === 'all' ? listing : listing.filter(page => hasTag(page, tag));
      container.replaceChildren(...filtered.map(entry));
      typeset(container);
      if (!filtered.length) container.textContent = '公開された記事はまだありません。';
      for (const button of filters?.children || []) {
        button.setAttribute('aria-pressed', String(button.textContent === tag));
      }
    }
    if (filters) {
      const tags = new Set(['all', ...listing.flatMap(page => page.tags)]);
      for (const tag of tags) {
        const button = document.createElement('button');
        button.textContent = tag;
        button.addEventListener('click', () => display(tag));
        filters.append(button);
      }
    }
    display(params.get('tag') || 'all');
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
    const slot = document.createElement('span');
    slot.className = 'media-slot';
    node.replaceWith(slot);
    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    caption.textContent = `Fig. ${index + 1}`;
    figure.append(node, caption);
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
  const pages = (await newestFirst()).filter(page => page.pureId !== post.id);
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

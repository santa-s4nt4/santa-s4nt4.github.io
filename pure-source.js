/* Public data only. No GitHub token belongs in this website. */
const PureArticles = (() => {
  const repository = 'santa-s4nt4/pure-notes';
  const branch = 'main';
  const root = `https://raw.githubusercontent.com/${repository}/${branch}/`;
  const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let currentFeed;
  const assetPath = path => /^assets\/[a-f0-9]{64}\.webp$/.test(path);
  const postPath = path => typeof path === 'string' && /^posts\/[^/\\]+\.md$/.test(path);
  const url = path => root + path.split('/').map(encodeURIComponent).join('/');
  async function feed() {
    if (currentFeed) return currentFeed;
    const response = await fetch(`${root}index.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('公開記事の一覧を取得できませんでした。');
    const data = await response.json();
    if (data.version !== 1 || !Array.isArray(data.articles)) throw new Error('公開記事の一覧の形式が不正です。');
    const seen = new Set();
    for (const post of data.articles) {
      if (!/^[a-f0-9]{32}$/.test(post.id) || seen.has(post.id) || !postPath(post.markdownPath) || typeof post.title !== 'string' || !Array.isArray(post.tags) || post.tags.some(tag => typeof tag !== 'string') || !Number.isFinite(post.updatedAt) || !Array.isArray(post.assets) || post.assets.some(path => !assetPath(path))) throw new Error('公開記事の項目が不正です。');
      seen.add(post.id);
    }
    currentFeed = data;
    return data;
  }
  const isAbout = post => post.title.trim().toLowerCase() === 'about';
  async function pages() {
    return (await feed()).articles.filter(post => !isAbout(post)).map(post => ({
      title: post.title, descriptions: post.tags.map(tag => `[${tag}]`), updated: post.updatedAt / 1000,
      image: post.assets.length ? url(post.assets[0]) : '', pureId: post.id, tags: post.tags,
    }));
  }
  const href = page => `viewer.html?post=${encodeURIComponent(page.pureId)}`;
  const work = page => page.tags?.some(tag => ['art work', 'client work'].includes(tag.toLowerCase()));
  function video(value) {
    let parsed; try { parsed = new URL(value); } catch { return null; }
    if (!['https:', 'http:'].includes(parsed.protocol)) return null;
    const host = parsed.hostname.replace(/^www\./, '');
    if (['youtu.be', 'youtube.com', 'm.youtube.com'].includes(host)) {
      const id = host === 'youtu.be' ? parsed.pathname.slice(1) : parsed.pathname === '/watch' ? parsed.searchParams.get('v') : /^\/(?:shorts|embed)\/([^/]+)$/.exec(parsed.pathname)?.[1];
      return id && /^[\w-]{11}$/.test(id) ? { src: `https://www.youtube-nocookie.com/embed/${id}`, title: 'YouTube' } : null;
    }
    if (['vimeo.com', 'player.vimeo.com'].includes(host)) {
      const match = /^\/(?:video\/)?(\d+)(?:\/([a-zA-Z0-9]+))?\/?$/.exec(parsed.pathname);
      return match ? { src: `https://player.vimeo.com/video/${match[1]}${match[2] ? `?h=${match[2]}` : ''}`, title: 'Vimeo' } : null;
    }
    return null;
  }
  // Published notes use each line's indentation rather than Markdown's lazy
  // list continuation: an unindented date after a bullet starts a new block.
  function explicitList(source) {
    if (!this.rules.block.list.test(source)) return false;
    const lines = source.split('\n');
    const bullet = /^( {0,3})([*+-]|\d{1,9}[.)])(?:([ ]+)(.*)|$)/;
    let contentIndent = 0;
    let offset = 0;
    for (const line of lines) {
      let column = 0;
      const expanded = [...line].map(character => {
        const width = character === '\t' ? 4 - column % 4 : 1;
        column += width;
        return character === '\t' ? ' '.repeat(width) : character;
      }).join('');
      const indent = expanded.search(/\S/);
      if (offset === 0 || (indent !== -1 && indent < contentIndent)) {
        const match = bullet.exec(expanded);
        if (!match) {
          if (offset === 0) return false;
          return marked.Tokenizer.prototype.list.call(this, source.slice(0, offset));
        }
        const padding = match[4] ? match[3].length : 1;
        contentIndent = match[1].length + match[2].length + (padding > 4 ? 1 : padding);
      }
      offset += line.length + 1;
    }
    return false;
  }
  function renderMarkdown(markdown, post) {
    const renderer = new marked.Marked({ gfm: true, breaks: true });
    renderer.use({ tokenizer: { list: explicitList }, extensions: [{
      name: 'pureTag', level: 'inline', start: source => source.indexOf('['),
      tokenizer(source) {
        const match = /^\[([^\]\n]+)\](?![\[(])/.exec(source);
        if (!match || /^https?:\/\//i.test(match[1])) return;
        return { type: 'pureTag', raw: match[0], text: match[1] };
      },
      renderer: token => `<a class="pure-tag" href="memorandum.html?tag=${encodeURIComponent(token.text)}">${escape(token.text)}</a>`,
    }] });
    // Sanitize first. Raw HTML cannot add scripts, embeds, forms, styles or event handlers.
    const fragment = DOMPurify.sanitize(renderer.parse(markdown), {
      RETURN_DOM_FRAGMENT: true,
      ALLOWED_TAGS: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'strong', 'em', 'del', 's', 'blockquote', 'pre', 'code', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'input'],
      ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'type', 'checked', 'disabled', 'start'],
    });
    for (const input of fragment.querySelectorAll('input')) {
      if (input.type !== 'checkbox') input.remove();
      else { input.disabled = true; input.closest('li')?.classList.add('task-item'); }
    }
    for (const image of fragment.querySelectorAll('img')) {
      const source = image.getAttribute('src') || '';
      if (/^\.\.\/assets\//.test(source) && post.assets.includes(source.slice(3))) image.src = url(source.slice(3));
      else if (!/^https:\/\//i.test(source)) { image.replaceWith(document.createTextNode(image.alt)); continue; }
      image.loading = 'lazy'; image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
    }
    for (const link of fragment.querySelectorAll('a')) {
      const destination = link.getAttribute('href') || '';
      if (/^https?:\/\//i.test(destination)) {
        link.classList.add('external-link');
        link.target = '_blank'; link.rel = 'noopener noreferrer';
      }
      else if (!/^memorandum\.html\?tag=/.test(destination) && !/^#/.test(destination)) {
        // Local/private paths are not public web pages. Keep their label readable.
        link.replaceWith(...link.childNodes);
      }
    }
    // Embeds are constructed from validated service URLs, never from supplied HTML.
    for (const element of fragment.querySelectorAll('p, li')) {
      const nodes = [...element.childNodes].filter(node => node.nodeType !== Node.TEXT_NODE || node.textContent.trim());
      if (nodes.length !== 1) continue;
      const candidate = nodes[0];
      const value = candidate.nodeType === Node.TEXT_NODE ? candidate.textContent.trim() : candidate.nodeName === 'A' ? candidate.getAttribute('href') : '';
      const embed = video(value);
      if (!embed) continue;
      const wrapper = document.createElement('div'); wrapper.className = 'video-container';
      const frame = document.createElement('iframe'); frame.src = embed.src; frame.title = embed.title; frame.loading = 'lazy';
      frame.allow = 'fullscreen; picture-in-picture'; frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
      wrapper.appendChild(frame); candidate.replaceWith(wrapper);
    }
    return fragment;
  }
  async function load(id, container = document.getElementById('main-content')) {
    const post = (await feed()).articles.find(post => post.id === id);
    if (!post) throw new Error('この記事は公開されていないか、取り下げられています。');
    const response = await fetch(`${url(post.markdownPath)}?v=${encodeURIComponent(post.contentHash || post.updatedAt)}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('記事を取得できませんでした。');
    const body = await response.text();
    container.replaceChildren(renderMarkdown(body, post));
    document.title = `${post.title} - Santa NARUSE`;
    return post;
  }
  async function loadAbout() {
    const container = document.getElementById('about-content');
    try {
      const post = (await feed()).articles.filter(isAbout).sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))[0];
      if (!post) { container.textContent = 'プロフィールは準備中です。'; return; }
      await load(post.id, container);
      document.title = 'About - Santa NARUSE';
    } catch (error) { container.textContent = 'プロフィールを取得できませんでした。時間をおいて再読み込みしてください。'; }
  }
  return { feed, pages, href, work, load, loadAbout, escape };
})();

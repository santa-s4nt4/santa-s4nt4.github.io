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
  function imageURL(source, post) {
    if (source.startsWith('../assets/') && post.assets.includes(source.slice(3))) return url(source.slice(3));
    return /^https:\/\//i.test(source) ? source : '';
  }
  // Share a parsed note between its viewer and the related-article list.
  const notes = new WeakMap();
  function note(post) {
    if (!notes.has(post)) notes.set(post, readNote(post));
    return notes.get(post);
  }
  function indexMetadata(post) {
    return { tags: post.tags, tagLines: post.tags.map(tag => [tag]), image: post.assets.length ? url(post.assets[0]) : '' };
  }
  function inlineParts(block) {
    return block.tokens?.filter(token => token.type !== 'text' || token.text.trim()) || [];
  }
  async function readNote(post) {
    const response = await fetch(`${url(post.markdownPath)}?v=${encodeURIComponent(post.contentHash || post.updatedAt)}`, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('記事を取得できませんでした。');
    const tokens = markdown.lexer(await response.text());
    const sections = tokens.filter(token => token.type === 'pureTags');
    const tagLines = sections.length ? sections.flatMap(section => section.lines) : indexMetadata(post).tagLines;
    const tags = [...new Set(tagLines.flat())];
    let image = '', previewVideo;
    // Only links on their own line become video players. Mark them on their
    // parent, then visit links and images in the original Markdown order.
    const standalone = new Set();
    markdown.walkTokens(tokens, token => {
      if (image) return;
      if (token.type === 'image') image = imageURL(token.href, post);
      if (previewVideo) return;
      if (standalone.has(token)) previewVideo = video(token.href);
      if (token.tokens && (token.type === 'paragraph' || token.type === 'text')) {
        const parts = inlineParts(token);
        for (const [i, part] of parts.entries()) {
          if (part.type !== 'link' || (i && parts[i - 1].type !== 'br')) continue;
          if (!parts[i + 1] || parts[i + 1].type === 'br') standalone.add(part);
        }
      }
    });
    return { tokens, tags, tagLines, image, previewVideo };
  }
  async function pages() {
    const posts = (await feed()).articles.filter(post => !isAbout(post));
    return Promise.all(posts.map(async post => {
      // One unavailable Markdown file must not hide the other public articles.
      const { tags, tagLines, image, previewVideo } = await note(post).catch(() => indexMetadata(post));
      return {
        title: post.title, descriptions: tags.map(tag => `[${tag}]`), updated: post.updatedAt / 1000,
        image, previewVideo, pureId: post.id, tags, tagLines,
      };
    }));
  }
  const href = page => `viewer.html?post=${encodeURIComponent(page.pureId)}`;
  const work = page => page.tags?.some(tag => ['art work', 'client work'].includes(tag.toLowerCase()));
  function video(value) {
    let parsed; try { parsed = new URL(value); } catch { return null; }
    if (!['https:', 'http:'].includes(parsed.protocol)) return null;
    const host = parsed.hostname.replace(/^www\./, '');
    if (['youtu.be', 'youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
      const id = host === 'youtu.be' ? parsed.pathname.slice(1) : parsed.pathname === '/watch' ? parsed.searchParams.get('v') : /^\/(?:shorts|embed|live)\/([^/]+)$/.exec(parsed.pathname)?.[1];
      if (!id || !/^[\w-]{11}$/.test(id)) return null;
      const time = parsed.searchParams.get('t') || parsed.searchParams.get('start');
      const start = /^(\d+)s?$/.exec(time)?.[1];
      return { src: `https://www.youtube-nocookie.com/embed/${id}${start ? '?start=' + start : ''}`, title: 'YouTube', youtubeId: id };
    }
    if (['vimeo.com', 'player.vimeo.com'].includes(host)) {
      const match = /^\/(?:video\/)?(\d+)(?:\/([a-zA-Z0-9]+))?\/?$/.exec(parsed.pathname);
      if (!match) return null;
      const hash = match[2] || parsed.searchParams.get('h') || '';
      if (hash && !/^[a-zA-Z0-9]+$/.test(hash)) return null;
      return {
        src: `https://player.vimeo.com/video/${match[1]}${hash ? '?h=' + hash : ''}`,
        title: 'Vimeo', vimeoURL: `https://vimeo.com/${match[1]}${hash ? '/' + hash : ''}`,
      };
    }
    return null;
  }
  // Convert a pasted player to a normal video link before Marked treats the
  // following caption as raw HTML. Only the canonical player URL survives.
  function videoEmbed(source) {
    const frame = /^ {0,3}(<div\b[^<>]*>\s*)?<iframe\b([^<>]*)>\s*<\/iframe>/i.exec(source);
    if (!frame) return false;
    const src = /\ssrc\s*=\s*(["'])(.*?)\1/i.exec(frame[2])?.[2];
    const embed = src && video(src.replaceAll('&amp;', '&'));
    if (!embed) return false;
    // Vimeo's responsive snippet includes a wrapper and a player script.
    // Consume those as part of the snippet without inserting either into the DOM.
    let raw = frame[0];
    if (frame[1]) {
      const end = /^\s*<\/div>/i.exec(source.slice(raw.length));
      if (!end) return false;
      raw += end[0];
    }
    if (embed.vimeoURL) {
      raw += /^\s*<script\s+src=["']https:\/\/player\.vimeo\.com\/api\/player\.js["']\s*>\s*<\/script>/i.exec(source.slice(raw.length))?.[0] || '';
    }
    const lineEnd = /^[ \t]*(?=\n|$)/.exec(source.slice(raw.length));
    if (!lineEnd) return false;
    raw += lineEnd[0];
    return { type: 'paragraph', raw, text: embed.src, tokens: this.lexer.inline(`<${embed.src}>`) };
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
  const markdown = new marked.Marked({ gfm: true, breaks: true });
  // A blank line is still a separate token here. After HTML rendering an
  // unrelated list separated by a blank line would look like a caption.
  function markMediaCaptions(blocks) {
    for (const [i, block] of blocks.entries()) {
      if (block.type !== 'list') continue;
      for (const item of block.items) markMediaCaptions(item.tokens);
      if (block.ordered || block.loose || !/^ {0,3}-\s/.test(block.raw)) continue;
      const previous = blocks[i - 1];
      if (previous?.type !== 'paragraph' && previous?.type !== 'text') continue;
      const parts = inlineParts(previous);
      const last = parts.at(-1);
      const linkedImage = last?.type === 'link' && last.tokens.length === 1 && last.tokens[0].type === 'image';
      const standaloneVideo = last?.type === 'link' && (parts.length === 1 || parts.at(-2).type === 'br') && video(last.href);
      if (last?.type === 'image' || linkedImage || standaloneVideo) block.mediaCaption = true;
    }
  }
  markdown.use({
    tokenizer: { list: explicitList, html: videoEmbed },
    renderer: {
      list(token) {
        if (!token.mediaCaption) return false;
        return '<ul class="media-description">' + token.items.map(item => this.listitem(item)).join('') + '</ul>\n';
      },
    },
    extensions: [{
      name: 'pureTags', level: 'block',
      tokenizer(source, tokens) {
        if (tokens !== this.lexer.tokens) return;
        const heading = /^ {0,3}##[ \t]+tags?[ \t]*(?:#+[ \t]*)?(?:\n|$)/i.exec(source);
        if (!heading) return;
        // Pure often places the first image or paragraph immediately after
        // [tags]. Only consume bracket-only lines, preserving [2023]-[2022].
        const lines = [];
        let end = heading[0].length;
        for (const line of source.slice(end).split('\n')) {
          if (line.trim()) {
            const values = [];
            const rest = line.replace(/\[([^\[\]]+)\]/g, (_, value) => {
              if (value.trim()) values.push(value.trim());
              return '';
            });
            if (!values.length || values.some(value => /^https?:\/\//i.test(value)) || /[^\s,*+、–—-]/.test(rest)) break;
            lines.push(values);
          }
          end += line.length + 1;
        }
        return { type: 'pureTags', raw: source.slice(0, end), lines };
      },
      renderer: () => '',
    }, {
      name: 'pureTag', level: 'inline', start: source => source.indexOf('['),
      tokenizer(source) {
        const match = /^\[([^\]\n]+)\](?![\[(])/.exec(source);
        if (!match || /^https?:\/\//i.test(match[1])) return;
        return { type: 'pureTag', raw: match[0], text: match[1] };
      },
      renderer: token => `<a class="pure-tag" href="memorandum.html?tag=${encodeURIComponent(token.text)}">${escape(token.text)}</a>`,
    }],
  });
  // Pure can refer to another note by [title] or by its Markdown filename.
  // Only resolve references to an unambiguous entry in the public feed.
  function referencedPost(link, destination) {
    if (link.classList.contains('pure-tag')) {
      const title = link.textContent.trim().normalize();
      const matches = currentFeed.articles.filter(item => item.title.trim().normalize() === title);
      if (matches.length === 1) return matches[0];
    } else if (/^[^/\\]+\.md$/i.test(destination)) {
      let filename;
      try { filename = decodeURIComponent(destination); } catch { return; }
      return currentFeed.articles.find(item => item.markdownPath.normalize() === 'posts/' + filename.normalize());
    }
  }
  function renderMarkdown(tokens, post) {
    markMediaCaptions(tokens);
    // Sanitize first. Raw HTML cannot add scripts, embeds, forms, styles or event handlers.
    const fragment = DOMPurify.sanitize(markdown.parser(tokens), {
      RETURN_DOM_FRAGMENT: true,
      ALLOWED_TAGS: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'strong', 'em', 'del', 's', 'blockquote', 'pre', 'code', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'input'],
      ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'type', 'checked', 'disabled', 'start'],
    });
    for (const input of fragment.querySelectorAll('input')) {
      if (input.type !== 'checkbox') input.remove();
      else { input.disabled = true; input.closest('li')?.classList.add('task-item'); }
    }
    for (const image of fragment.querySelectorAll('img')) {
      const source = imageURL(image.getAttribute('src') || '', post);
      if (!source) { image.replaceWith(document.createTextNode(image.alt)); continue; }
      image.src = source;
      image.loading = 'lazy'; image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
    }
    for (const link of fragment.querySelectorAll('a')) {
      const destination = link.getAttribute('href') || '';
      const target = referencedPost(link, destination);
      if (target) {
        link.classList.add('pure-tag');
        link.href = isAbout(target) ? '/about' : href({ pureId: target.id });
      } else if (/^https?:\/\//i.test(destination)) {
        link.classList.add('external-link');
        link.target = '_blank'; link.rel = 'noopener noreferrer';
      }
      else if (!/^memorandum\.html\?tag=/.test(destination) && !/^#/.test(destination)) {
        // Local/private paths are not public web pages. Keep their label readable.
        link.replaceWith(...link.childNodes);
      }
    }
    // A Pure paragraph may contain several media lines without blank lines.
    for (const element of fragment.querySelectorAll('p, li')) {
      const nodes = [...element.childNodes].filter(node => node.nodeType !== Node.TEXT_NODE || node.textContent.trim());
      for (const [i, candidate] of nodes.entries()) {
        if (i && nodes[i - 1].nodeName !== 'BR') continue;
        const next = nodes[i + 1];
        if (next && next.nodeName !== 'BR' && !next.matches?.('ul.media-description')) continue;
        const value = candidate.nodeType === Node.TEXT_NODE ? candidate.textContent.trim() : candidate.nodeName === 'A' ? candidate.getAttribute('href') : '';
        const embed = video(value);
        if (!embed) continue;
        const wrapper = document.createElement('div'); wrapper.className = 'video-container';
        const frame = document.createElement('iframe'); frame.src = embed.src; frame.title = embed.title; frame.loading = 'lazy';
        frame.allow = 'fullscreen; picture-in-picture'; frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
        wrapper.appendChild(frame); candidate.replaceWith(wrapper);
      }
    }
    return fragment;
  }
  async function load(id, container = document.getElementById('main-content')) {
    const post = (await feed()).articles.find(post => post.id === id);
    if (!post) throw new Error('この記事は公開されていないか、取り下げられています。');
    const { tokens, tags, tagLines } = await note(post);
    container.replaceChildren(renderMarkdown(tokens, post));
    document.title = `${post.title} - Santa NARUSE`;
    return { ...post, tags, tagLines };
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

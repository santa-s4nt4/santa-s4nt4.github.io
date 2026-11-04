let allPages = [];
const workTags = new Set(['art work', 'client work']);
const tagsOf = page => page.tags.map(tag => tag.toLowerCase());

function setupLogFilters(selected) {
  const nav = document.querySelector('.filter-nav');
  if (!nav) return;
  const tags = ['all', ...new Set(allPages.filter(page => !PureArticles.work(page)).flatMap(page => page.tags).filter(tag => tag !== 'all'))];
  if (!tags.includes(selected)) tags.push(selected);
  nav.replaceChildren();
  for (const tag of tags) {
    const button = document.createElement('button');
    button.textContent = tag; button.className = 'filter-btn';
    button.onclick = () => displayLog(tag);
    nav.appendChild(button);
  }
}

async function fetchPublicData(pageType, currentId = null, foundTags = []) {
  try {
    allPages = (await PureArticles.pages()).sort((a, b) => b.updated - a.updated || a.pureId.localeCompare(b.pureId));
    if (pageType === 'works') displayWorks('all');
    else if (pageType === 'log') {
      const selected = new URLSearchParams(location.search).get('tag') || 'all';
      setupLogFilters(selected); displayLog(selected);
    } else if (pageType === 'related') displayRelatedLinks(currentId, foundTags);
  } catch (error) {
    console.error(error);
    const target = document.getElementById(pageType === 'works' ? 'works-grid' : pageType === 'log' ? 'log-grid' : 'related-grid');
    if (target) target.textContent = '記事の一覧を取得できませんでした。時間をおいて再読み込みしてください。';
  }
}

function displayRelatedLinks(currentId, tags) {
  const container = document.getElementById('related-grid');
  const section = document.querySelector('.related-section');
  if (!container || !section) return;
  const selected = new Set(tags.map(tag => tag.toLowerCase()));
  const pages = allPages.filter(page => page.pureId !== currentId && tagsOf(page).some(tag => selected.has(tag)));
  section.hidden = pages.length === 0;
  if (!pages.length) return;
  const works = tags.some(tag => workTags.has(tag.toLowerCase()));
  container.classList.toggle('log-list', !works);
  if (works) renderGrid(pages, container); else renderLogList(pages, container);
}

function displayLog(filter) {
  const container = document.getElementById('log-grid');
  if (!container) return;
  for (const button of document.querySelectorAll('.filter-btn')) button.classList.toggle('active', button.textContent === filter);
  renderLogList(allPages.filter(page => !PureArticles.work(page) && (filter === 'all' || tagsOf(page).includes(filter.toLowerCase()))), container);
}

function renderLogList(pages, container) {
  container.replaceChildren();
  if (!pages.length) { emptyList(container); return; }
  for (const page of pages) {
    const row = document.createElement('div'); row.className = 'log-row';
    const date = new Date(page.updated * 1000);
    const dateLabel = [String(date.getFullYear()).slice(-2), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('/');
    row.innerHTML = `
      <a href="${PureArticles.href(page)}" class="log-link">
        <div class="log-title-area"><span class="log-date">${dateLabel}</span><h3 class="log-title">${PureArticles.escape(page.title)}</h3></div>
        <div class="log-type-tag">${PureArticles.escape(page.tags[0] || '')}</div>
      </a>`;
    container.appendChild(row);
  }
}

function displayWorks(filter) {
  const container = document.getElementById('works-grid');
  if (!container) return;
  for (const button of document.querySelectorAll('.filter-nav .filter-btn')) button.classList.toggle('active', button.textContent.trim().toLowerCase() === filter.toLowerCase());
  renderGrid(allPages.filter(page => PureArticles.work(page) && (filter === 'all' || tagsOf(page).includes(filter.toLowerCase()))), container);
}

function emptyList(container) {
  const message = document.createElement('p'); message.className = 'loading'; message.textContent = '公開された記事はまだありません。';
  container.appendChild(message);
}

function renderGrid(pages, container) {
  container.replaceChildren();
  if (!pages.length) { emptyList(container); return; }
  const previewImage = document.getElementById('hover-preview-image');
  const previewContainer = document.getElementById('hover-preview-container');
  for (const page of pages) {
    const row = document.createElement('div'); row.className = 'work-row';
    const type = tagsOf(page).includes('art work') ? 'art work' : 'client work';
    row.innerHTML = `<a href="${PureArticles.href(page)}" class="row-link"><div class="title-area"><h3>${PureArticles.escape(page.title)}</h3></div><div class="type-tag">${type}</div></a>`;
    if (previewImage && previewContainer) {
      row.addEventListener('mouseenter', () => {
        if (page.image) { previewImage.style.backgroundImage = `url("${page.image}")`; previewContainer.style.opacity = '1'; }
      });
      row.addEventListener('mouseleave', () => { previewContainer.style.opacity = '0'; });
    }
    container.appendChild(row);
  }
}

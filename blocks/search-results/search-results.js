/*
 * Search results (/busca?q=): one search across the site.
 *   - Conteúdos: published AEM pages (site query index, scripts/content-search.js);
 *   - Cursos: the product-list-page block authored on the same page (Commerce catalog, it
 *     reads ?q= itself). This block only shows / hides that block's section.
 * Tabs: Tudo | Cursos (N) | Conteúdos (N); the active tab is kept in ?tipo=.
 * Authoring (key-value table, all optional):
 *   title        | heading (default "Resultados da busca")
 *   contentLimit | pages shown on the "Tudo" tab (default 3)
 */
import { readBlockConfig } from '../../scripts/aem.js';
import { pageTitle, searchContent } from '../../scripts/content-search.js';

const TABS = [
  { id: 'tudo', label: 'Tudo' },
  { id: 'cursos', label: 'Cursos' },
  { id: 'conteudos', label: 'Conteúdos' },
];

const el = (tag, className, ...children) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children.filter((c) => c !== null && c !== undefined));
  return e;
};

// parent folders of the page (the page itself is the title)
const breadcrumb = (path) => ['Início', ...path.split('/').filter(Boolean).slice(0, -1)
  .map((part) => part.replace(/-/g, ' '))].join(' › ');

function pageCard(page) {
  const link = el('a', 'search-results-card');
  link.href = page.path;
  if (page.image) {
    const img = el('img', 'search-results-card-image');
    img.src = page.image.replace(/(\?.*)?$/, '?width=400&format=webply&optimize=medium');
    img.alt = '';
    img.loading = 'lazy';
    img.width = 400;
    img.height = 225;
    link.append(img);
    link.classList.add('has-image');
  }
  link.append(el(
    'div',
    'search-results-card-body',
    el('p', 'search-results-card-path', breadcrumb(page.path)),
    el('h3', 'search-results-card-title', pageTitle(page)),
    page.description ? el('p', 'search-results-card-description', page.description) : null,
  ));
  return el('li', '', link);
}

function searchForm(phrase) {
  const form = el('form', 'search-results-form');
  form.action = window.location.pathname;
  form.method = 'get';
  form.setAttribute('role', 'search');
  const label = el('label', 'search-results-label', 'Buscar no Sebrae');
  label.htmlFor = 'search-results-input';
  const input = el('input', 'search-results-input');
  input.id = 'search-results-input';
  input.type = 'search';
  input.name = 'q';
  input.value = phrase;
  input.placeholder = 'O que você procura? Ex.: MEI, marketing, finanças';
  input.autocomplete = 'off';
  const submit = el('button', 'search-results-submit', 'Buscar');
  submit.type = 'submit';
  form.append(label, input, submit);
  return form;
}

export default async function decorate(block) {
  const config = readBlockConfig(block);
  const contentLimit = parseInt(config.contentlimit, 10) || 3;
  const params = new URLSearchParams(window.location.search);
  const phrase = (params.get('q') || '').trim();

  // authored rows stay in the DOM (hidden) so the block keeps its Universal Editor instrumentation
  const source = el('div', 'search-results-source', ...block.children);
  source.hidden = true;

  const heading = el('h1', 'search-results-title', config.title || 'Resultados da busca');
  const summary = el('p', 'search-results-summary');
  summary.setAttribute('role', 'status');
  summary.setAttribute('aria-live', 'polite');
  const tablist = el('div', 'search-results-tabs');
  tablist.setAttribute('role', 'group');
  tablist.setAttribute('aria-label', 'Tipo de resultado');
  const pages = el('section', 'search-results-pages');
  pages.setAttribute('aria-labelledby', 'search-results-pages-title');
  const pagesTitle = el('h2', 'search-results-pages-title', 'Conteúdos');
  pagesTitle.id = 'search-results-pages-title';
  const pagesList = el('ul', 'search-results-list');
  const more = el('button', 'search-results-more');
  more.type = 'button';
  pages.append(pagesTitle, pagesList, more);
  block.replaceChildren(heading, searchForm(phrase), summary, tablist, pages, source);

  // the courses come from the product-list-page block on this page
  const productBlock = block.closest('main')?.querySelector('.product-list-page');
  const productSection = productBlock?.closest('.section');

  const counts = { cursos: null, conteudos: null };
  const buttons = {};
  let active = TABS.some((t) => t.id === params.get('tipo')) ? params.get('tipo') : 'tudo';
  let pageResults = [];

  const renderPages = () => {
    const limit = active === 'tudo' ? contentLimit : pageResults.length;
    pagesList.replaceChildren(...pageResults.slice(0, limit).map(pageCard));
    more.hidden = active !== 'tudo' || pageResults.length <= contentLimit;
    more.textContent = `Ver todos os ${pageResults.length} conteúdos`;
    pages.hidden = !phrase || active === 'cursos' || (active === 'tudo' && !pageResults.length);
    if (active === 'conteudos' && !pageResults.length && phrase) {
      pagesList.replaceChildren(el('li', 'search-results-empty', `Nenhum conteúdo encontrado para "${phrase}".`));
      pages.hidden = false;
    }
  };

  const renderTabs = () => {
    TABS.forEach(({ id, label }) => {
      const count = id === 'tudo' ? null : counts[id];
      buttons[id].textContent = count === null ? label : `${label} (${count})`;
      buttons[id].setAttribute('aria-pressed', String(id === active));
    });
    if (counts.cursos !== null && counts.conteudos !== null && phrase) {
      const total = counts.cursos + counts.conteudos;
      summary.textContent = total
        ? `${total} ${total === 1 ? 'resultado' : 'resultados'} para "${phrase}"`
        : `Nenhum resultado para "${phrase}". Tente outras palavras.`;
    }
  };

  const select = (id) => {
    active = id;
    const url = new URL(window.location.href);
    if (id === 'tudo') url.searchParams.delete('tipo'); else url.searchParams.set('tipo', id);
    window.history.replaceState(null, '', url);
    if (productSection) productSection.style.display = id === 'conteudos' ? 'none' : '';
    renderTabs();
    renderPages();
  };

  TABS.forEach(({ id }) => {
    const button = el('button', 'search-results-tab');
    button.type = 'button';
    button.addEventListener('click', () => select(id));
    buttons[id] = button;
    tablist.append(button);
  });
  more.addEventListener('click', () => select('conteudos'));
  tablist.hidden = !phrase;
  if (!phrase) summary.textContent = 'Digite um termo para buscar cursos e conteúdos do Sebrae.';
  if (!productSection) counts.cursos = 0;
  select(active);

  // courses count: the product-list-page drop-in announces each search on the event bus
  if (productSection && phrase) {
    import('@dropins/tools/event-bus.js').then(({ events }) => {
      events.on('search/result', ({ result } = {}) => {
        counts.cursos = result?.totalCount || 0;
        renderTabs();
      }, { eager: true });
    }).catch(() => {});
  }

  if (phrase) {
    const { items, totalCount } = await searchContent(phrase, 100);
    pageResults = items;
    counts.conteudos = totalCount;
    renderTabs();
    renderPages();
  }
}

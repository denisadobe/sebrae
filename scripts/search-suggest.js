/*
 * Header search suggestions, in two groups fetched in parallel as the visitor types:
 *   - Cursos: Commerce catalog (product discovery drop-in, "popover" scope so it never
 *     disturbs a product-list-page on the same page);
 *   - Conteúdos: published AEM pages (site query index, scripts/content-search.js).
 * Each group fails on its own. Ends with a link to the full results page.
 * Loaded by the header on the first focus of the search field.
 */
import { formatPrice } from './product-card.js';
import { pageTitle, searchContent } from './content-search.js';

const MIN_CHARS = 2;
const PRODUCTS = 4;
const PAGES = 3;
const DELAY = 250;
const VISIBILITY = { attribute: 'visibility', in: ['Search', 'Catalog, Search'] };

const el = (tag, className, ...children) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children.filter((c) => c !== null && c !== undefined));
  return e;
};

function thumbnail(url) {
  if (!url) return el('span', 'nav-suggest-thumb');
  const img = el('img', 'nav-suggest-thumb');
  img.src = url.replace(/^http:/, 'https:');
  img.alt = '';
  img.loading = 'lazy';
  img.width = 64;
  img.height = 36;
  return img;
}

const link = (href, ...children) => {
  const a = el('a', 'nav-suggest-link', ...children);
  a.href = href;
  return el('li', 'nav-suggest-item', a);
};

function group(title, items) {
  const heading = el('p', 'nav-suggest-heading', title);
  return el('div', 'nav-suggest-group', heading, el('ul', 'nav-suggest-list', ...items));
}

/** Commerce search, loaded on first use; resolves to null when the store is unavailable. */
let commerce;
const loadCommerce = () => {
  if (!commerce) {
    commerce = (async () => {
      const { getProductLink, initializeSearch } = await import('./commerce.js');
      await initializeSearch();
      const { search } = await import('@dropins/storefront-product-discovery/api.js');
      return { search, getProductLink };
    })().catch((e) => {
      // eslint-disable-next-line no-console
      console.error('search-suggest: commerce unavailable', e);
      return null;
    });
  }
  return commerce;
};

async function findProducts(phrase) {
  const store = await loadCommerce();
  if (!store) return [];
  const { items = [] } = await store.search({
    phrase, pageSize: PRODUCTS, filter: [VISIBILITY],
  }, { scope: 'popover' }) || {};
  return items.map((product) => link(
    store.getProductLink(product.sku),
    thumbnail(product.images?.find((i) => i.roles?.includes('thumbnail'))?.url
      || product.images?.[0]?.url),
    el('span', 'nav-suggest-name', product.name),
    el('span', 'nav-suggest-price', formatPrice(product)),
  ));
}

async function findPages(phrase) {
  const { items } = await searchContent(phrase, PAGES);
  return items.map((page) => link(
    page.path,
    thumbnail(page.image),
    el('span', 'nav-suggest-name', pageTitle(page)),
  ));
}

export default async function addSuggestions(form, searchPage) {
  const input = form.querySelector('.nav-search-input');
  const panel = el('div', 'nav-suggest');
  panel.id = 'nav-suggest';
  panel.hidden = true;
  const status = el('p', 'nav-suggest-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const groups = el('div', 'nav-suggest-groups');
  const all = el('a', 'nav-suggest-all');
  panel.append(status, groups, all);
  form.append(panel);
  input.setAttribute('aria-controls', panel.id);
  input.setAttribute('aria-expanded', 'false');

  const show = (open) => {
    panel.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
  };

  loadCommerce(); // warm up while the visitor types

  let timer;
  let last = 0;
  const run = async () => {
    const phrase = input.value.trim();
    if (phrase.length < MIN_CHARS) {
      show(false);
      return;
    }
    last += 1;
    const id = last;
    status.textContent = 'Buscando…';
    status.hidden = false;
    groups.replaceChildren();
    all.hidden = true;
    show(true);
    const [products, pages] = await Promise.all([
      findProducts(phrase).catch(() => []),
      findPages(phrase).catch(() => []),
    ]);
    if (id !== last) return; // a newer phrase is on its way
    if (!products.length && !pages.length) {
      status.textContent = `Nenhum resultado para "${phrase}".`;
      return;
    }
    status.textContent = '';
    status.hidden = true;
    groups.replaceChildren(
      ...(products.length ? [group('Cursos', products)] : []),
      ...(pages.length ? [group('Conteúdos', pages)] : []),
    );
    all.href = `${searchPage}?q=${encodeURIComponent(phrase)}`;
    all.textContent = `Ver todos os resultados para "${phrase}"`;
    all.hidden = false;
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(run, DELAY);
  });
  input.addEventListener('focus', () => {
    if (input.value.trim().length >= MIN_CHARS && groups.children.length) show(true);
  });
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      show(false);
      input.focus();
    }
    if (e.key === 'ArrowDown' && e.target === input && !panel.hidden) {
      e.preventDefault();
      panel.querySelector('a:not([hidden])')?.focus();
    }
  });
  document.addEventListener('click', (e) => {
    if (!form.contains(e.target)) show(false);
  });
  form.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !form.contains(e.relatedTarget)) show(false);
  });

  // the field may already hold text when the module finishes loading
  if (input.value.trim().length >= MIN_CHARS && document.activeElement === input) run();
}

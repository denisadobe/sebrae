/*
 * Header search suggestions: as the visitor types, the product discovery drop-in looks the
 * phrase up in the Commerce catalog (Catalog Service, "popover" scope so it never disturbs a
 * product-list-page on the same page) and lists the first products under the field, plus a
 * link to all results. Loaded by the header on the first focus of the search field.
 */
import { getProductLink, initializeSearch } from './commerce.js';
import { formatPrice } from './product-card.js';

const MIN_CHARS = 2;
const LIMIT = 5;
const DELAY = 250;
const VISIBILITY = { attribute: 'visibility', in: ['Search', 'Catalog, Search'] };

const el = (tag, className, ...children) => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children.filter((c) => c !== null && c !== undefined));
  return e;
};

function thumbnail(product) {
  const url = product.images?.find((i) => i.roles?.includes('thumbnail'))?.url
    || product.images?.[0]?.url;
  if (!url) return el('span', 'nav-suggest-thumb');
  const img = el('img', 'nav-suggest-thumb');
  img.src = url.replace(/^http:/, 'https:');
  img.alt = '';
  img.loading = 'lazy';
  img.width = 64;
  img.height = 36;
  return img;
}

export default async function addSuggestions(form, searchPage) {
  const input = form.querySelector('.nav-search-input');
  const panel = el('div', 'nav-suggest');
  panel.id = 'nav-suggest';
  panel.hidden = true;
  const status = el('p', 'nav-suggest-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const list = el('ul', 'nav-suggest-list');
  const all = el('a', 'nav-suggest-all');
  panel.append(status, list, all);
  form.append(panel);
  input.setAttribute('aria-controls', panel.id);
  input.setAttribute('aria-expanded', 'false');

  const show = (open) => {
    panel.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
  };

  let search;
  try {
    await initializeSearch();
    ({ search } = await import('@dropins/storefront-product-discovery/api.js'));
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('search-suggest: commerce unavailable', e);
    return;
  }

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
    list.replaceChildren();
    all.hidden = true;
    show(true);
    try {
      const { items = [], totalCount = 0 } = await search({
        phrase, pageSize: LIMIT, filter: [VISIBILITY],
      }, { scope: 'popover' }) || {};
      if (id !== last) return; // a newer phrase is on its way
      if (!items.length) {
        status.textContent = `Nenhum curso encontrado para "${phrase}".`;
        return;
      }
      status.textContent = `${totalCount} ${totalCount === 1 ? 'resultado' : 'resultados'} para "${phrase}"`;
      list.replaceChildren(...items.map((product) => {
        const link = el(
          'a',
          'nav-suggest-link',
          thumbnail(product),
          el('span', 'nav-suggest-name', product.name),
          el('span', 'nav-suggest-price', formatPrice(product)),
        );
        link.href = getProductLink(product.sku);
        return el('li', 'nav-suggest-item', link);
      }));
      all.href = `${searchPage}?q=${encodeURIComponent(phrase)}`;
      all.textContent = 'Ver todos os resultados';
      all.hidden = false;
    } catch (e) {
      if (id !== last) return;
      status.textContent = 'Não foi possível buscar agora. Tente novamente.';
    }
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(run, DELAY);
  });
  input.addEventListener('focus', () => {
    if (input.value.trim().length >= MIN_CHARS && list.children.length) show(true);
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

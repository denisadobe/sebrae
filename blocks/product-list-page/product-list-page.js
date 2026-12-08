/*
 * Product list: Adobe Commerce product discovery drop-in — search / category listing with
 * filters (facets), sort, pagination and product cards with add to cart.
 * Authoring (key-value table, all optional):
 *   category  | catalog category path (e.g. apparel) — empty = whole catalog
 *   pageSize  | products per page (default 9)
 *   label     | card eyebrow, e.g. "Curso online / Marketing" (default "Curso online")
 * The search phrase comes from ?q= (header search can link here).
 */
import { readBlockConfig } from '../../scripts/aem.js';
import {
  getProductLink, initializeCart, initializeSearch,
} from '../../scripts/commerce.js';
import { availability, eyebrow, priceTag } from '../../scripts/product-card.js';

const div = (name) => {
  const d = document.createElement('div');
  d.className = `product-list-page-${name}`;
  return d;
};

const VISIBILITY = { attribute: 'visibility', in: ['Search', 'Catalog, Search'] };

/**
 * Scrolls the results into view and keeps them there while content above (showcases) is
 * still loading, until the visitor scrolls on their own or the layout settles (max 4 s).
 */
function keepInView(target) {
  const scroll = () => {
    const nav = document.querySelector('header .nav-wrapper');
    const offset = (nav?.getBoundingClientRect().bottom || 0) + 16;
    window.scrollTo({ top: window.scrollY + target.getBoundingClientRect().top - offset });
  };
  const observer = new ResizeObserver(scroll);
  const stop = () => {
    observer.disconnect();
    ['wheel', 'touchstart', 'keydown'].forEach((e) => window.removeEventListener(e, stop));
  };
  ['wheel', 'touchstart', 'keydown'].forEach((e) => window.addEventListener(e, stop, { passive: true }));
  observer.observe(document.body);
  setTimeout(stop, 4000);
  requestAnimationFrame(scroll);
}

export default async function decorate(block) {
  const config = readBlockConfig(block);
  const category = (config.category || '').trim().replace(/^\/|\/$/g, '');
  const pageSize = parseInt(config.pagesize, 10) || 9;
  const params = new URLSearchParams(window.location.search);
  const phrase = params.get('q') || '';

  // authored rows stay in the DOM (hidden) so the block keeps its Universal Editor instrumentation
  const source = div('source');
  source.append(...block.children);
  source.hidden = true;

  const info = div('info');
  info.setAttribute('role', 'status');
  info.setAttribute('aria-live', 'polite');
  const toggle = div('toggle');
  const facets = div('facets');
  const sort = div('sort');
  const list = div('list');
  const pagination = div('pagination');
  const alert = div('alert');
  alert.setAttribute('role', 'status');
  const wrapper = div('wrapper');
  wrapper.append(info, toggle, facets, sort, list, pagination);
  block.replaceChildren(alert, wrapper, source);

  try {
    await initializeSearch();
    const [
      { search }, { render }, { events }, components, SearchResults, Facets, SortBy, Pagination,
    ] = await Promise.all([
      import('@dropins/storefront-product-discovery/api.js'),
      import('@dropins/storefront-product-discovery/render.js'),
      import('@dropins/tools/event-bus.js'),
      import('@dropins/tools/components.js'),
      ...['SearchResults', 'Facets', 'SortBy', 'Pagination']
        .map((name) => import(`@dropins/storefront-product-discovery/containers/${name}.js`).then((m) => m.default)),
    ]);
    const { Button, Icon, provider: UI } = components;

    events.on('search/result', ({ result, request }) => {
      const total = result?.totalCount || 0;
      block.classList.toggle('is-empty', total === 0);
      const label = `${total} ${total === 1 ? 'resultado' : 'resultados'}`;
      info.textContent = request?.phrase ? `${label} para "${request.phrase}"` : label;
    }, { eager: true });

    await search({
      phrase,
      currentPage: parseInt(params.get('page'), 10) || 1,
      pageSize,
      sort: category ? [{ attribute: 'position', direction: 'DESC' }] : [],
      filter: [
        VISIBILITY,
        ...(category ? [{ attribute: 'categoryPath', eq: category }] : []),
      ],
    }).catch((e) => {
      // eslint-disable-next-line no-console
      console.error('product-list-page: search failed', e);
    });

    const addToCart = async (product) => {
      alert.className = 'product-list-page-alert';
      try {
        await initializeCart();
        const { addProductsToCart } = await import('@dropins/storefront-cart/api.js');
        await addProductsToCart([{ sku: product.sku, quantity: 1 }]);
        alert.classList.add('is-success');
        alert.textContent = `"${product.name}" foi adicionado ao carrinho.`;
      } catch (error) {
        alert.classList.add('is-error');
        alert.textContent = `Não foi possível adicionar ao carrinho: ${error.message}`;
      }
    };

    // products with options (size, color...) are configured on the product page
    const cartButton = (product) => {
      const host = document.createElement('div');
      host.className = 'product-list-page-card-action';
      const needsOptions = product.typename === 'ComplexProductView';
      UI.render(Button, {
        children: needsOptions ? 'Ver opções' : 'Adicionar ao carrinho',
        'aria-label': `${needsOptions ? 'Ver opções de' : 'Adicionar ao carrinho:'} ${product.name}`,
        icon: needsOptions ? undefined : Icon({ source: 'Cart' }),
        variant: 'primary',
        ...(needsOptions
          ? { href: getProductLink(product.sku) }
          : { onClick: () => addToCart(product), disabled: product.inStock === false }),
      })(host);
      return host;
    };

    await Promise.all([
      render.render(SortBy, {})(sort),
      render.render(Pagination, { onPageChange: () => window.scrollTo({ top: 0, behavior: 'smooth' }) })(pagination),
      UI.render(Button, {
        children: 'Filtros',
        icon: Icon({ source: 'Burger' }),
        variant: 'secondary',
        onClick: () => facets.classList.toggle('is-visible'),
      })(toggle),
      render.render(Facets, {})(facets),
      render.render(SearchResults, {
        routeProduct: (product) => getProductLink(product.sku),
        slots: {
          // Sebrae card content: eyebrow + bold title, availability + price
          ProductName: (ctx) => {
            const title = document.createElement('h3');
            title.className = 'product-card-title';
            const a = document.createElement('a');
            a.className = 'product-card-name';
            a.href = getProductLink(ctx.product.sku);
            a.textContent = ctx.product.name;
            title.append(a);
            const wrap = document.createElement('div');
            wrap.className = 'product-list-page-card-heading';
            wrap.append(eyebrow(config.label), title);
            ctx.replaceWith(wrap);
          },
          ProductPrice: (ctx) => {
            const footer = document.createElement('div');
            footer.className = 'product-card-footer';
            footer.append(availability(ctx.product), priceTag(ctx.product));
            ctx.replaceWith(footer);
          },
          ProductActions: (ctx) => ctx.replaceWith(cartButton(ctx.product)),
        },
      })(list),
    ]);
    // header search lands here with ?q=: bring the results (not the showcases above) into view
    // (not on the /busca page, where the search-results block sits above with the pages)
    if (phrase && !document.querySelector('.search-results')) {
      keepInView(block.closest('.section') || block);
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('product-list-page:', error);
    info.textContent = 'Não foi possível carregar os produtos no momento.';
  }
}

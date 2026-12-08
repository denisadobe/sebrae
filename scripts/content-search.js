/*
 * AEM content search: looks pages up in the site query index (/query-index.json, published
 * pages only — configured in the site config, see PROGRESSO.md). The index is fetched once
 * per page view and searched in the browser: every word of the phrase must appear (accents
 * and case ignored) in the title, description, tags or the indexed text; title matches rank
 * first. Fine for hundreds / a few thousand pages.
 */
const INDEX_URL = '/query-index.json';

const normalize = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const parseTags = (tags) => {
  if (Array.isArray(tags)) return tags;
  try {
    const parsed = JSON.parse(tags || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return String(tags).split(',').map((t) => t.trim()).filter(Boolean);
  }
};

/** Page title without the " | Sebrae" suffix used for SEO. */
export const pageTitle = (entry) => String(entry.title || entry.path).split(' | ')[0].trim();

let indexReady;
export function loadContentIndex() {
  if (!indexReady) {
    indexReady = fetch(`${INDEX_URL}?limit=5000`)
      .then((resp) => (resp.ok ? resp.json() : { data: [] }))
      .then(({ data = [] }) => data
        .filter((e) => e.path && !/noindex/i.test(e.robots || ''))
        .map((e) => {
          const tags = parseTags(e.tags);
          return {
            ...e,
            tags,
            haystack: {
              title: normalize(e.title),
              meta: normalize(`${e.description} ${tags.join(' ')}`),
              content: normalize(e.content),
            },
          };
        }))
      .catch(() => []);
  }
  return indexReady;
}

/**
 * Searches published pages.
 * @returns {Promise<{ items: object[], totalCount: number }>}
 */
export async function searchContent(phrase, limit = 10) {
  const words = normalize(phrase).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return { items: [], totalCount: 0 };
  const index = await loadContentIndex();
  const scored = index.map((entry) => {
    const { title, meta, content } = entry.haystack;
    let score = 0;
    const all = words.every((w) => {
      let hit = false;
      if (title.includes(w)) { score += 5; hit = true; }
      if (meta.includes(w)) { score += 2; hit = true; }
      if (content.includes(w)) { score += 1; hit = true; }
      return hit;
    });
    return { entry, score: all ? score : 0 };
  }).filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || (b.entry.lastModified || 0) - (a.entry.lastModified || 0));
  return { items: scored.slice(0, limit).map((r) => r.entry), totalCount: scored.length };
}

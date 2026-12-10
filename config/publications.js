const PUBLICATIONS = Object.freeze({
  travel: Object.freeze({
    slug: 'travel',
    name: 'Travel',
    description: 'Discover destinations, journeys and travel experiences.',
    categories: Object.freeze([
      'destinations',
      'travel-guides',
      'adventure',
      'hotels',
      'travel-tips',
    ]),
  }),
  food: Object.freeze({
    slug: 'food',
    name: 'Food',
    description: 'Discover recipes, cuisines and food culture.',
    categories: Object.freeze([
      'recipes',
      'world-cuisines',
      'healthy-food',
      'cooking-tips',
      'food-culture',
    ]),
  }),
  yoga: Object.freeze({
    slug: 'yoga',
    name: 'Yoga',
    description: 'Explore yoga, mindfulness and wellness.',
    categories: Object.freeze([
      'asanas',
      'meditation',
      'breathwork',
      'mindfulness',
      'wellness',
    ]),
  }),
  tech: Object.freeze({
    slug: 'tech',
    name: 'Tech',
    description: 'Explore software development and technology.',
    categories: Object.freeze([
      'flutter',
      'dart',
      'react-js',
      'node-js',
      'ui-ux',
      'widgets',
      'widget-lifecycle',
    ]),
  }),
});

const PUBLICATION_SLUGS = Object.freeze(Object.keys(PUBLICATIONS));

const normalizeSlug = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

const isValidPublication = (slug) =>
  PUBLICATION_SLUGS.includes(normalizeSlug(slug));

const getPublication = (slug) => {
  const normalized = normalizeSlug(slug);
  return PUBLICATIONS[normalized] || null;
};

const getAllPublications = () => PUBLICATION_SLUGS.map((slug) => PUBLICATIONS[slug]);

const isValidCategoryForPublication = (publicationSlug, categorySlug) => {
  const pub = getPublication(publicationSlug);
  if (!pub) return false;
  return pub.categories.includes(normalizeSlug(categorySlug));
};

module.exports = {
  PUBLICATIONS,
  PUBLICATION_SLUGS,
  normalizeSlug,
  isValidPublication,
  getPublication,
  getAllPublications,
  isValidCategoryForPublication,
};

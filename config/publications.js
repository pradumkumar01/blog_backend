const PUBLICATIONS = Object.freeze({
  travel: Object.freeze({
    slug: 'travel',
    name: 'Travel',
    tagline: 'Dispatches, routes & slow journeys',
    description: 'Discover destinations, journeys and travel experiences.',
    theme: Object.freeze({
      primary: '#1D5D78',
      secondary: '#E8DCC8',
      background: '#FFFFFF',
      accent: '#0E7490',
    }),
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
    tagline: 'Seasonal kitchens, heritage & craft',
    description: 'Discover recipes, cuisines and food culture.',
    theme: Object.freeze({
      primary: '#B85C38',
      secondary: '#E8D5B7',
      background: '#FFF9F0',
      accent: '#9A3412',
    }),
    categories: Object.freeze([
      'recipes',
      'breakfast',
      'lunch',
      'dinner',
      'desserts',
      'indian-cuisine',
      'healthy-food',
      'snacks',
      'drinks',
    ]),
  }),
  yoga: Object.freeze({
    slug: 'yoga',
    name: 'Yoga',
    tagline: 'Movement, breath & mindful living',
    description: 'Explore yoga, mindfulness and wellness.',
    theme: Object.freeze({
      primary: '#718C78',
      secondary: '#DCE5D5',
      background: '#FAF9F4',
      accent: '#4D7C5D',
    }),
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
    tagline: 'Engineering, architecture & interfaces',
    description: 'Explore software development and technology.',
    theme: Object.freeze({
      primary: '#253858',
      secondary: '#6C8AE4',
      background: '#F7F9FC',
      accent: '#0284C7',
    }),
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

const slugifyCategory = (value) =>
  typeof value === 'string'
    ? value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    : '';

const formatCategoryName = (slug) => {
  const SPECIAL_LABELS = {
    'ui-ux': 'UI/UX',
    'react-js': 'React.js',
    'node-js': 'Node.js',
  };
  const normalized = normalizeSlug(slug);
  if (SPECIAL_LABELS[normalized]) return SPECIAL_LABELS[normalized];
  return normalized
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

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
  slugifyCategory,
  formatCategoryName,
  isValidPublication,
  getPublication,
  getAllPublications,
  isValidCategoryForPublication,
};

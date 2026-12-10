const Category = require('../models/categoryModel');
const {
  getPublication,
  normalizeSlug,
  formatCategoryName,
} = require('../config/publications');

/**
 * Idempotently seeds default categories from config/publications.js
 * when a publication has no categories in MongoDB yet.
 */
const ensureDefaultCategories = async (publicationSlug) => {
  const pub = getPublication(publicationSlug);
  if (!pub) return;

  const existingCount = await Category.countDocuments({ publication: pub.slug });
  if (existingCount > 0) return;

  const ops = pub.categories.map((catSlug, index) => ({
    updateOne: {
      filter: { publication: pub.slug, slug: catSlug },
      update: {
        $setOnInsert: {
          publication: pub.slug,
          name: formatCategoryName(catSlug),
          slug: catSlug,
          isActive: true,
          order: index,
        },
      },
      upsert: true,
    },
  }));

  if (ops.length > 0) {
    await Category.bulkWrite(ops, { ordered: false }).catch((err) => {
      // Ignore duplicate key races if concurrent requests seed at the same time
      if (err?.code !== 11000) throw err;
    });
  }
};

const getCategoriesForPublication = async (
  publicationSlug,
  { includeInactive = false } = {}
) => {
  const pub = getPublication(publicationSlug);
  if (!pub) return [];

  await ensureDefaultCategories(pub.slug);

  const filter = { publication: pub.slug };
  if (!includeInactive) {
    filter.isActive = true;
  }

  return Category.find(filter).sort({ order: 1, name: 1 }).lean();
};

const isActiveCategoryForPublication = async (publicationSlug, categorySlug) => {
  const pub = getPublication(publicationSlug);
  const normalizedCategory = normalizeSlug(categorySlug);
  if (!pub || !normalizedCategory) return false;

  await ensureDefaultCategories(pub.slug);

  const match = await Category.exists({
    publication: pub.slug,
    slug: normalizedCategory,
    isActive: true,
  });
  return Boolean(match);
};

module.exports = {
  ensureDefaultCategories,
  getCategoriesForPublication,
  isActiveCategoryForPublication,
};

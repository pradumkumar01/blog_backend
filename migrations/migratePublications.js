require('dotenv').config();
const mongoose = require('mongoose');
const Blog = require('../models/blogModel');
const {
  PUBLICATIONS,
  isValidPublication,
  isValidCategoryForPublication,
  normalizeSlug,
} = require('../config/publications');

const KEYWORD_TO_PUBLICATION = Object.freeze({
  // Tech
  tech: 'tech',
  technology: 'tech',
  flutter: 'tech',
  dart: 'tech',
  'react-js': 'tech',
  react: 'tech',
  'node-js': 'tech',
  nodejs: 'tech',
  node: 'tech',
  'ui-ux': 'tech',
  widgets: 'tech',
  'widget-lifecycle': 'tech',
  javascript: 'tech',
  typescript: 'tech',
  backend: 'tech',
  frontend: 'tech',
  // Yoga
  yoga: 'yoga',
  asanas: 'yoga',
  meditation: 'yoga',
  breathwork: 'yoga',
  mindfulness: 'yoga',
  wellness: 'yoga',
  // Travel
  travel: 'travel',
  destinations: 'travel',
  'travel-guides': 'travel',
  adventure: 'travel',
  hotels: 'travel',
  'travel-tips': 'travel',
  // Food
  food: 'food',
  recipes: 'food',
  'world-cuisines': 'food',
  'healthy-food': 'food',
  'cooking-tips': 'food',
  'food-culture': 'food',
  cooking: 'food',
});

/**
 * Infers a single unambiguous publication from a legacy blog's category and tags.
 * Returns null if no match or if ambiguous across multiple publications.
 */
const inferPublication = (doc) => {
  const candidates = new Set();
  const tokens = [];

  if (doc.category) {
    tokens.push(normalizeSlug(doc.category));
  }
  if (Array.isArray(doc.tags)) {
    for (const tag of doc.tags) {
      tokens.push(normalizeSlug(tag));
    }
  }

  for (const token of tokens) {
    if (KEYWORD_TO_PUBLICATION[token]) {
      candidates.add(KEYWORD_TO_PUBLICATION[token]);
    }
  }

  if (candidates.size === 1) {
    return [...candidates][0];
  }
  return null;
};

/**
 * Idempotently migrates legacy blog documents missing a `publication` field.
 */
const migratePublications = async ({
  defaultPublication = process.env.DEFAULT_MIGRATION_PUBLICATION || '',
  dryRun = false,
  logger = console,
} = {}) => {
  const normalizedDefault = normalizeSlug(defaultPublication);
  if (normalizedDefault && !isValidPublication(normalizedDefault)) {
    throw new Error(`Invalid defaultPublication: '${defaultPublication}'`);
  }

  const collection = Blog.collection;
  const legacyDocs = await collection
    .find({
      $or: [
        { publication: { $exists: false } },
        { publication: null },
        { publication: '' },
      ],
    })
    .toArray();

  const summary = {
    totalInspected: legacyDocs.length,
    updated: 0,
    skipped: 0,
    failed: 0,
    details: [],
  };

  for (const doc of legacyDocs) {
    try {
      const inferred = inferPublication(doc);
      const targetPub = inferred || (normalizedDefault || null);

      if (!targetPub) {
        summary.skipped += 1;
        summary.details.push({
          id: doc._id.toString(),
          title: doc.title,
          status: 'skipped',
          reason: 'Ambiguous or unmapped category/tags and no defaultPublication provided',
        });
        continue;
      }

      const currentCat = normalizeSlug(doc.category);
      const targetCategory = isValidCategoryForPublication(targetPub, currentCat)
        ? currentCat
        : PUBLICATIONS[targetPub].categories[0];

      if (!dryRun) {
        const updateSet = {
          publication: targetPub,
          category: targetCategory,
          _migratedByPublicationScript: true,
        };
        if (currentCat && currentCat !== targetCategory) {
          updateSet._legacyCategory = doc.category;
        }
        await collection.updateOne({ _id: doc._id }, { $set: updateSet });
      }

      summary.updated += 1;
      summary.details.push({
        id: doc._id.toString(),
        title: doc.title,
        status: dryRun ? 'would_update' : 'updated',
        publication: targetPub,
        category: targetCategory,
      });
    } catch (err) {
      summary.failed += 1;
      summary.details.push({
        id: doc._id?.toString(),
        title: doc.title,
        status: 'failed',
        error: err.message,
      });
    }
  }

  logger.log(
    `[Migration] Inspected: ${summary.totalInspected}, Updated: ${summary.updated}, Skipped: ${summary.skipped}, Failed: ${summary.failed}`
  );

  return summary;
};

/**
 * Rolls back documents updated by migratePublications().
 */
const rollbackPublications = async ({ logger = console } = {}) => {
  const collection = Blog.collection;
  const migratedDocs = await collection
    .find({ _migratedByPublicationScript: true })
    .toArray();

  let rolledBack = 0;
  for (const doc of migratedDocs) {
    const updateOp = {
      $unset: {
        publication: '',
        _migratedByPublicationScript: '',
        _legacyCategory: '',
      },
    };
    if (doc._legacyCategory) {
      updateOp.$set = { category: doc._legacyCategory };
    }
    await collection.updateOne({ _id: doc._id }, updateOp);
    rolledBack += 1;
  }

  logger.log(`[Rollback] Reverted ${rolledBack} migrated blog document(s).`);
  return { rolledBack };
};

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    const isRollback = args.includes('--rollback');
    const dryRun = args.includes('--dry-run');
    const defaultArg = args.find((a) => a.startsWith('--default='));
    const defaultPublication = defaultArg ? defaultArg.split('=')[1] : undefined;

    if (!process.env.MONGO_URI) {
      console.error('MONGO_URI is required to run migration.');
      process.exit(1);
    }

    await mongoose.connect(process.env.MONGO_URI);
    try {
      if (isRollback) {
        await rollbackPublications();
      } else {
        await migratePublications({ defaultPublication, dryRun });
      }
    } finally {
      await mongoose.disconnect();
    }
  })().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}

module.exports = {
  inferPublication,
  migratePublications,
  rollbackPublications,
};

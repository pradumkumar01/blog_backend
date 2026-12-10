const request = require('supertest');
const { setupTestDB } = require('./setup');
const app = require('../app');
const User = require('../models/userModel');
const Blog = require('../models/blogModel');
const {
  migratePublications,
  rollbackPublications,
} = require('../migrations/migratePublications');

setupTestDB();

const registerUser = async (email, name = 'Author') => {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123',
  });
  return res.body.data;
};

describe('Multi-Publication Platform API & Migration', () => {
  it('lists all publications, single publication details, categories, and rejects unknown slugs', async () => {
    const listRes = await request(app).get('/api/publications');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.map((p) => p.slug)).toEqual(['travel', 'food', 'yoga', 'tech']);

    const techRes = await request(app).get('/api/publications/tech');
    expect(techRes.status).toBe(200);
    expect(techRes.body.data.name).toBe('Tech');

    const catRes = await request(app).get('/api/publications/yoga/categories');
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.categories).toContain('meditation');

    const notFoundRes = await request(app).get('/api/publications/unknown');
    expect(notFoundRes.status).toBe(404);
  });

  it('creates articles in travel, food, yoga, and tech, and rejects invalid publication or category mismatches', async () => {
    const { token } = await registerUser('multi@example.com', 'Multi Author');

    const samples = [
      {
        title: 'Best Places in Japan',
        description: 'A complete travel guide to Japan.',
        content: 'Explore Kyoto temples, Tokyo streets, and Hokkaido nature trails.',
        publication: 'travel',
        category: 'destinations',
      },
      {
        title: 'Authentic Ramen Recipe',
        description: 'Homemade tonkotsu ramen from scratch.',
        content: 'Simmer pork bones for twelve hours with garlic, ginger, and tare.',
        publication: 'food',
        category: 'recipes',
      },
      {
        title: 'Morning Pranayama Guide',
        description: 'Breathwork techniques for calm focus.',
        content: 'Practice alternate nostril breathing and deep diaphragmatic inhales.',
        publication: 'yoga',
        category: 'breathwork',
      },
      {
        title: 'Flutter Widget Lifecycle',
        description: 'Understanding StatefulWidget lifecycle methods.',
        content: 'Learn initState, didChangeDependencies, build, and dispose in Flutter.',
        publication: 'tech',
        category: 'widget-lifecycle',
      },
    ];

    for (const sample of samples) {
      const res = await request(app)
        .post('/api/blogs')
        .set('Authorization', `Bearer ${token}`)
        .send(sample);
      expect(res.status).toBe(201);
      expect(res.body.data.publication).toBe(sample.publication);
      expect(res.body.data.category).toBe(sample.category);
      expect(res.body.data.readingTime.minutes).toBeGreaterThanOrEqual(1);
    }

    // Reject invalid publication
    const invalidPub = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Invalid Pub',
        description: 'Testing invalid publication rejection.',
        content: 'Some content for invalid publication test.',
        publication: 'sports',
        category: 'destinations',
      });
    expect(invalidPub.status).toBe(400);

    // Reject cross-publication category mismatch (Travel article with Tech category)
    const mismatch = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Mismatched Category',
        description: 'Travel article should not accept Flutter category.',
        content: 'Some content for mismatch test.',
        publication: 'travel',
        category: 'flutter',
      });
    expect(mismatch.status).toBe(400);
  });

  it('isolates relatedArticles by publication and computes publication stats', async () => {
    const { token: t1 } = await registerUser('pub1@example.com', 'Pub One');
    const { token: t2 } = await registerUser('pub2@example.com', 'Pub Two');

    const travel1 = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${t1}`)
      .send({
        title: 'Alps Adventure',
        description: 'Hiking across the Swiss Alps.',
        content: 'A week-long alpine trek with scenic mountain huts.',
        publication: 'travel',
        category: 'adventure',
        tags: ['hiking'],
      });

    await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${t2}`)
      .send({
        title: 'Patagonia Adventure',
        description: 'Trekking in southern Chile.',
        content: 'Torres del Paine trails and weather tips.',
        publication: 'travel',
        category: 'adventure',
        tags: ['hiking'],
      });

    await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${t2}`)
      .send({
        title: 'Node.js Streams',
        description: 'Handling large payloads with Node streams.',
        content: 'Backpressure and pipeline patterns in Node.js.',
        publication: 'tech',
        category: 'node-js',
        tags: ['hiking'],
      });

    const travelId = travel1.body.data._id;
    await request(app)
      .post(`/api/blogs/${travelId}/like`)
      .set('Authorization', `Bearer ${t2}`);

    const detailRes = await request(app).get(`/api/blogs/${travelId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.relatedArticles.length).toBe(1);
    expect(detailRes.body.data.relatedArticles[0].publication).toBe('travel');
    expect(detailRes.body.data.relatedArticles[0].title).toBe('Patagonia Adventure');

    const statsRes = await request(app).get('/api/publications/travel/stats');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.totalArticles).toBe(2);
    expect(statsRes.body.data.totalLikes).toBe(1);
    expect(statsRes.body.data.totalAuthors).toBe(2);
    expect(statsRes.body.data.latestPublicationDate).toBeTruthy();
  });

  it('enforces publication-level author assignments when configured by admin', async () => {
    const { user, token: userToken } = await registerUser('assigned@example.com', 'Assigned Writer');

    await User.create({
      name: 'Admin',
      email: 'pubadmin@example.com',
      password: 'AdminPassword1',
      role: 'admin',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'pubadmin@example.com',
      password: 'AdminPassword1',
    });

    const assignRes = await request(app)
      .patch(`/api/users/${user._id}/publications`)
      .set('Authorization', `Bearer ${adminLogin.body.data.token}`)
      .send({ assignedPublications: ['food'] });
    expect(assignRes.status).toBe(200);

    const denied = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Unauthorized Tech Post',
        description: 'Should be blocked because user is only assigned to food.',
        content: 'Content for publication permission test.',
        publication: 'tech',
        category: 'node-js',
      });
    expect(denied.status).toBe(403);

    const allowed = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Allowed Food Post',
        description: 'Should succeed because user is assigned to food.',
        content: 'Content for allowed food publication post.',
        publication: 'food',
        category: 'recipes',
      });
    expect(allowed.status).toBe(201);
  });

  it('idempotently migrates legacy blogs without publication and supports rollback', async () => {
    const { user } = await registerUser('legacy@example.com', 'Legacy Author');

    await Blog.collection.insertMany([
      {
        title: 'Legacy Flutter Guide',
        description: 'Old flutter article without publication.',
        author: user._id,
        category: 'flutter',
        tags: ['dart'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'Legacy Yoga Flow',
        description: 'Old yoga article without publication.',
        author: user._id,
        category: 'general',
        tags: ['yoga', 'mindfulness'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'Ambiguous Legacy Post',
        description: 'Cannot be inferred without default.',
        author: user._id,
        category: 'general',
        tags: ['misc'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const silentLogger = { log: () => {} };
    const firstRun = await migratePublications({ logger: silentLogger });
    expect(firstRun.totalInspected).toBe(3);
    expect(firstRun.updated).toBe(2);
    expect(firstRun.skipped).toBe(1);
    expect(firstRun.failed).toBe(0);

    // Idempotent second run should update 0
    const secondRun = await migratePublications({ logger: silentLogger });
    expect(secondRun.totalInspected).toBe(1);
    expect(secondRun.updated).toBe(0);
    expect(secondRun.skipped).toBe(1);

    // Rollback restores legacy docs
    const rb = await rollbackPublications({ logger: silentLogger });
    expect(rb.rolledBack).toBe(2);
  });

  it('enforces strict 4-publication isolation across queries, search, stats, updates, and author spoofing', async () => {
    const { user: u1, token: t1 } = await registerUser('iso1@example.com', 'Iso One');
    const { user: u2, token: t2 } = await registerUser('iso2@example.com', 'Iso Two');

    // Empty publication stats check
    const emptyStats = await request(app).get('/api/publications/food/stats');
    expect(emptyStats.status).toBe(200);
    expect(emptyStats.body.data).toMatchObject({
      publication: 'food',
      totalArticles: 0,
      totalPublishedArticles: 0,
      totalLikes: 0,
      totalAuthors: 0,
      latestPublicationDate: null,
    });

    // Simulated DB failure on stats endpoint
    const aggSpy = jest.spyOn(Blog, 'aggregate').mockRejectedValueOnce(new Error('Stats DB error'));
    const statsErr = await request(app).get('/api/publications/food/stats');
    expect(statsErr.status).toBe(500);
    expect(statsErr.body.success).toBe(false);
    aggSpy.mockRestore();

    // Create one article in each of the 4 publications; attempt author spoofing on travel
    const travelRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${t1}`)
      .send({
        title: 'Kyoto Temples',
        description: 'Exploring historic temples in Kyoto.',
        content: 'UniqueKeywordRamenInContent is not food here, just travel notes.',
        publication: 'travel',
        category: 'destinations',
        tags: ['japan'],
        author: u2._id,
      });
    expect(travelRes.status).toBe(201);
    expect(travelRes.body.data.author._id).toBe(u1._id);

    await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${t2}`)
      .send({
        title: 'Miso Ramen Bowl',
        description: 'Warm miso broth with noodles.',
        content: 'Simmer UniqueKeywordRamenInContent broth with miso paste.',
        publication: 'food',
        category: 'recipes',
        tags: ['japan'],
      });

    await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${t1}`)
      .send({
        title: 'Sun Salutation Flow',
        description: 'Energizing morning asana sequence.',
        content: 'Step through Surya Namaskar with steady breath.',
        publication: 'yoga',
        category: 'asanas',
        tags: ['morning'],
      });

    await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${t2}`)
      .send({
        title: 'Flutter Navigation',
        description: 'Routing in Flutter apps.',
        content: 'Using GoRouter in production Flutter projects.',
        publication: 'tech',
        category: 'flutter',
        tags: ['mobile'],
      });

    // Each publication feed returns only its own articles
    for (const pub of ['travel', 'food', 'yoga', 'tech']) {
      const feed = await request(app).get(`/api/blogs?publication=${pub}`);
      expect(feed.status).toBe(200);
      expect(feed.body.data.length).toBe(1);
      expect(feed.body.data[0].publication).toBe(pub);
      expect(feed.body.pagination.totalBlogs).toBe(1);
    }

    // Cross-publication category query returns 0 results (no Tech leakage into Travel)
    const crossCat = await request(app).get('/api/blogs?publication=travel&category=flutter');
    expect(crossCat.status).toBe(200);
    expect(crossCat.body.data).toEqual([]);
    expect(crossCat.body.pagination.totalBlogs).toBe(0);

    // Search in content isolated to food
    const contentSearch = await request(app).get(
      '/api/blogs?publication=food&search=UniqueKeywordRamenInContent'
    );
    expect(contentSearch.status).toBe(200);
    expect(contentSearch.body.data.length).toBe(1);
    expect(contentSearch.body.data[0].publication).toBe('food');

    // Update publication without matching category is rejected; valid pair succeeds
    const travelId = travelRes.body.data._id;
    const badUpdate = await request(app)
      .put(`/api/blogs/${travelId}`)
      .set('Authorization', `Bearer ${t1}`)
      .send({ publication: 'tech' });
    expect(badUpdate.status).toBe(400);

    const goodUpdate = await request(app)
      .put(`/api/blogs/${travelId}`)
      .set('Authorization', `Bearer ${t1}`)
      .send({ publication: 'tech', category: 'node-js' });
    expect(goodUpdate.status).toBe(200);
    expect(goodUpdate.body.data.publication).toBe('tech');
    expect(goodUpdate.body.data.category).toBe('node-js');
  });

  it('supports admin category CRUD, prevents duplicates, enforces RBAC, and blocks unsafe deletion', async () => {
    const { token: userToken } = await registerUser('catuser@example.com', 'Normal User');

    await User.create({
      name: 'Cat Admin',
      email: 'catadmin@example.com',
      password: 'AdminPassword1',
      role: 'admin',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'catadmin@example.com',
      password: 'AdminPassword1',
    });
    const adminToken = adminLogin.body.data.token;

    // Non-admin cannot create category
    const forbidden = await request(app)
      .post('/api/publications/travel/categories')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Solo Travel' });
    expect(forbidden.status).toBe(403);

    // Admin creates a new category
    const created = await request(app)
      .post('/api/publications/travel/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Solo Travel' });
    expect(created.status).toBe(201);
    expect(created.body.data.slug).toBe('solo-travel');
    const catId = created.body.data._id;

    // Duplicate name or slug in same publication is rejected
    const dup = await request(app)
      .post('/api/publications/travel/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'solo travel' });
    expect(dup.status).toBe(409);

    // Article created with new category succeeds
    const blogRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Solo Backpacking in Peru',
        description: 'A practical solo travel guide for Peru.',
        content: 'Safety, hostels, and bus routes across Cusco and Lima.',
        publication: 'travel',
        category: 'solo-travel',
      });
    expect(blogRes.status).toBe(201);

    // Deleting category with dependent articles fails with 409
    const unsafeDelete = await request(app)
      .delete(`/api/publications/travel/categories/${catId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(unsafeDelete.status).toBe(409);

    // Reassigning & deleting succeeds and updates the article
    const safeDelete = await request(app)
      .delete(`/api/publications/travel/categories/${catId}?reassignTo=destinations`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(safeDelete.status).toBe(200);
    expect(safeDelete.body.data.reassignedArticles).toBe(1);

    const updatedBlog = await request(app).get(`/api/blogs/${blogRes.body.data._id}`);
    expect(updatedBlog.body.data.category).toBe('destinations');

    // Deactivating a category blocks new articles in that category
    const catsRes = await request(app).get('/api/publications/yoga/categories');
    const meditationCat = catsRes.body.data.categoryDetails.find(
      (c) => c.slug === 'meditation'
    );
    const deactivateRes = await request(app)
      .put(`/api/publications/yoga/categories/${meditationCat._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);

    const blockedPost = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Blocked Meditation Post',
        description: 'Should fail because meditation is inactive.',
        content: 'Content for inactive category check.',
        publication: 'yoga',
        category: 'meditation',
      });
    expect(blockedPost.status).toBe(400);
  });

  it('supports optional structured recipe metadata on food articles and rejects invalid recipe payloads', async () => {
    const { token } = await registerUser('chef@example.com', 'Chef');

    const recipeRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Classic Cardamom Pancakes',
        description: 'Fluffy morning pancakes infused with freshly ground cardamom.',
        content: 'Whisk dry ingredients, fold in wet ingredients, and cook on a warm griddle.',
        publication: 'food',
        category: 'breakfast',
        recipe: {
          preparationTime: 10,
          cookingTime: 15,
          servings: 4,
          difficulty: 'easy',
          ingredients: [
            { name: 'Flour', quantity: '2 cups' },
            { name: 'Milk', quantity: '1 cup' },
          ],
          instructions: [
            { step: 1, description: 'Mix dry ingredients.' },
            { step: 2, description: 'Cook on medium heat until golden.' },
          ],
        },
      });
    expect(recipeRes.status).toBe(201);
    expect(recipeRes.body.data.recipe.totalTime).toBe(25);
    expect(recipeRes.body.data.recipe.ingredients).toHaveLength(2);
    expect(recipeRes.body.data.recipe.instructions).toHaveLength(2);

    // Invalid recipe metadata (negative prep time) is rejected
    const badRecipe = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Bad Recipe',
        description: 'Testing invalid recipe payload rejection.',
        content: 'Content for invalid recipe test.',
        publication: 'food',
        category: 'desserts',
        recipe: {
          preparationTime: -5,
        },
      });
    expect(badRecipe.status).toBe(400);
  });
});

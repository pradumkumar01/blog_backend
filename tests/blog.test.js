const fs = require('fs/promises');
const path = require('path');
const request = require('supertest');
const { setupTestDB } = require('./setup');
const app = require('../app');
const User = require('../models/userModel');
const Blog = require('../models/blogModel');

setupTestDB();

const createAndLoginUser = async (overrides = {}) => {
  const payload = {
    name: overrides.name || 'Author One',
    email: overrides.email || `user_${Date.now()}_${Math.random()}@example.com`,
    password: 'Password123',
  };
  const res = await request(app).post('/api/auth/register').send(payload);
  return {
    user: res.body.data.user,
    token: res.body.data.token,
  };
};

describe('Blog CRUD, Pagination, Search, Filtering & Image Upload', () => {
  it('creates, fetches, updates, and deletes a blog with ownership enforcement', async () => {
    const owner = await createAndLoginUser({ name: 'Owner User', email: 'owner@example.com' });
    const other = await createAndLoginUser({ name: 'Other User', email: 'other@example.com' });

    // Unauthenticated create fails
    const unauthCreate = await request(app).post('/api/blogs').send({
      title: 'Test Blog Title',
      description: 'This is a valid description for testing.',
      content: 'Full article content for testing unauthenticated access.',
      publication: 'tech',
      category: 'node-js',
    });
    expect(unauthCreate.status).toBe(401);

    // Validation failure
    const invalidCreate = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Hi', description: 'Short' });
    expect(invalidCreate.status).toBe(400);

    // Valid create
    const createRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'Production Node.js Architecture',
        description: 'Building scalable Express and MongoDB applications.',
        content: 'Detailed architectural patterns for Express 5 and Mongoose applications.',
        publication: 'tech',
        category: 'node-js',
        tags: ['nodejs', 'express'],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.author.name).toBe('Owner User');
    expect(createRes.body.data.author.email).toBeUndefined();
    expect(createRes.body.data.likes).toBeUndefined();
    expect(createRes.body.data.publication).toBe('tech');
    expect(createRes.body.data.readingTime).toBeDefined();
    const blogId = createRes.body.data._id;

    // Fetch single blog
    const getRes = await request(app).get(`/api/blogs/${blogId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.title).toBe('Production Node.js Architecture');
    expect(getRes.body.data.publicationInfo.slug).toBe('tech');
    expect(Array.isArray(getRes.body.data.relatedArticles)).toBe(true);

    // Invalid MongoDB ID returns 400
    const badIdRes = await request(app).get('/api/blogs/not-a-valid-id');
    expect(badIdRes.status).toBe(400);

    // Missing blog returns 404
    const notFoundRes = await request(app).get('/api/blogs/507f1f77bcf86cd799439011');
    expect(notFoundRes.status).toBe(404);

    // Other user cannot update
    const forbiddenUpdate = await request(app)
      .put(`/api/blogs/${blogId}`)
      .set('Authorization', `Bearer ${other.token}`)
      .send({ title: 'Hacked Title' });
    expect(forbiddenUpdate.status).toBe(403);

    // Owner can update
    const ownerUpdate = await request(app)
      .put(`/api/blogs/${blogId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Updated Node.js Architecture' });
    expect(ownerUpdate.status).toBe(200);
    expect(ownerUpdate.body.data.title).toBe('Updated Node.js Architecture');

    // Other user cannot delete
    const forbiddenDelete = await request(app)
      .delete(`/api/blogs/${blogId}`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(forbiddenDelete.status).toBe(403);

    // Owner can delete
    const deleteRes = await request(app)
      .delete(`/api/blogs/${blogId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(deleteRes.status).toBe(200);

    const afterDelete = await request(app).get(`/api/blogs/${blogId}`);
    expect(afterDelete.status).toBe(404);
  });

  it('allows admin to update and delete any user blog', async () => {
    const owner = await createAndLoginUser({ email: 'writer@example.com' });
    const createRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        title: 'User Blog Post',
        description: 'Some detailed blog content for admin moderation.',
        content: 'Full article content for admin moderation test.',
        publication: 'tech',
        category: 'react-js',
      });
    const blogId = createRes.body.data._id;

    await User.create({
      name: 'Super Admin',
      email: 'superadmin@example.com',
      password: 'AdminPassword1',
      role: 'admin',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'superadmin@example.com',
      password: 'AdminPassword1',
    });
    const adminToken = adminLogin.body.data.token;

    const adminUpdate = await request(app)
      .put(`/api/blogs/${blogId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Moderated Title' });
    expect(adminUpdate.status).toBe(200);

    const adminDelete = await request(app)
      .delete(`/api/blogs/${blogId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDelete.status).toBe(200);
  });

  it('supports pagination, publication, search, category, author, tags, and sorting', async () => {
    const author1 = await createAndLoginUser({ email: 'a1@example.com' });
    const author2 = await createAndLoginUser({ email: 'a2@example.com' });

    await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${author1.token}`)
      .send({
        title: 'Flutter State Management',
        description: 'Deep dive into Riverpod and Bloc in Flutter.',
        content: 'Full guide on Flutter state management.',
        publication: 'tech',
        category: 'flutter',
        tags: ['flutter', 'mobile'],
      });

    await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${author2.token}`)
      .send({
        title: 'Healthy Morning Routine',
        description: 'Tips for better sleep and nutrition.',
        content: 'Mindful morning practices for daily wellness.',
        publication: 'yoga',
        category: 'wellness',
        tags: ['health'],
      });

    await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${author1.token}`)
      .send({
        title: 'Flutter Animations Guide',
        description: 'Smooth 60fps animations for Flutter apps.',
        content: 'Using implicit and explicit animations in Flutter.',
        publication: 'tech',
        category: 'flutter',
        tags: ['flutter', 'ui'],
      });

    const searchRes = await request(app).get(
      '/api/blogs?page=1&limit=1&publication=tech&search=flutter&category=flutter&sort=newest'
    );
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.length).toBe(1);
    expect(searchRes.body.pagination).toEqual({
      totalBlogs: 2,
      currentPage: 1,
      totalPages: 2,
      limit: 1,
      hasNextPage: true,
      hasPreviousPage: false,
    });

    const authorFilterRes = await request(app).get(
      `/api/blogs?publication=yoga&author=${author2.user._id}&tags=health`
    );
    expect(authorFilterRes.status).toBe(200);
    expect(authorFilterRes.body.data.length).toBe(1);
    expect(authorFilterRes.body.data[0].title).toBe('Healthy Morning Routine');
  });

  it('uploads valid image files, rejects invalid/spoofed files, and replaces old images', async () => {
    const owner = await createAndLoginUser({ email: 'imguser@example.com' });
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const uploadRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${owner.token}`)
      .field('title', 'Blog With Image')
      .field('description', 'Testing multipart image upload for blog post.')
      .field('content', 'Full content for multipart image upload test.')
      .field('publication', 'tech')
      .field('category', 'node-js')
      .field('tags', 'upload,test')
      .attach('image', fakePng, { filename: 'cover.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.image).toMatch(/^\/uploads\/blog-.*\.png$/);

    const badFileRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${owner.token}`)
      .field('title', 'Invalid File Blog')
      .field('description', 'Should fail because text file is not an image.')
      .field('content', 'Full content for invalid file test.')
      .field('publication', 'tech')
      .field('category', 'node-js')
      .attach('image', Buffer.from('hello world'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });

    expect(badFileRes.status).toBe(400);
    expect(badFileRes.body.success).toBe(false);

    // Spoofed PNG MIME type with non-image content rejected
    const spoofedRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${owner.token}`)
      .field('title', 'Spoofed Image Blog')
      .field('description', 'Should fail signature verification.')
      .field('content', 'Full content for spoofed image test.')
      .field('publication', 'tech')
      .field('category', 'node-js')
      .attach('image', Buffer.from('<script>alert(1)</script>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });

    expect(spoofedRes.status).toBe(400);
    expect(spoofedRes.body.success).toBe(false);

    // Image replacement removes the old file from disk
    const blogId = uploadRes.body.data._id;
    const oldFilename = path.basename(uploadRes.body.data.image);
    const oldFilePath = path.join(__dirname, '..', 'uploads', oldFilename);

    const replaceRes = await request(app)
      .put(`/api/blogs/${blogId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .attach('image', fakePng, { filename: 'new-cover.png', contentType: 'image/png' });

    expect(replaceRes.status).toBe(200);
    expect(replaceRes.body.data.image).not.toBe(uploadRes.body.data.image);
    await expect(fs.access(oldFilePath)).rejects.toThrow();
  });

  it('handles pagination boundaries, 404 routes, security headers, and DB errors', async () => {
    const outOfRange = await request(app).get('/api/blogs?page=99&limit=10');
    expect(outOfRange.status).toBe(200);
    expect(outOfRange.body.data).toEqual([]);
    expect(outOfRange.body.pagination.hasNextPage).toBe(false);
    expect(outOfRange.body.pagination.hasPreviousPage).toBe(true);

    const invalidPage = await request(app).get('/api/blogs?page=0');
    expect(invalidPage.status).toBe(400);

    const unknownRoute = await request(app).get('/api/nonexistent');
    expect(unknownRoute.status).toBe(404);
    expect(unknownRoute.headers['x-content-type-options']).toBe('nosniff');

    const spy = jest.spyOn(Blog, 'find').mockImplementationOnce(() => {
      throw new Error('Simulated DB failure');
    });
    const dbErrRes = await request(app).get('/api/blogs');
    expect(dbErrRes.status).toBe(500);
    expect(dbErrRes.body.success).toBe(false);
    spy.mockRestore();
  });
});

const request = require('supertest');
const { setupTestDB } = require('./setup');
const app = require('../app');
const User = require('../models/userModel');

setupTestDB();

const registerUser = async (email, name = 'Tester') => {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123',
  });
  return res.body.data;
};

describe('Likes & Comments API', () => {
  it('likes and unlikes a blog atomically and prevents duplicate likes', async () => {
    const { token: authorToken } = await registerUser('author@example.com', 'Author');
    const { token: readerToken } = await registerUser('reader@example.com', 'Reader');

    const blogRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({
        title: 'Likeable Blog Post',
        description: 'Testing atomic like and unlike operations.',
        content: 'Full content for like and unlike testing.',
        publication: 'tech',
        category: 'node-js',
      });
    const blogId = blogRes.body.data._id;

    // Like blog
    const likeRes = await request(app)
      .post(`/api/blogs/${blogId}/like`)
      .set('Authorization', `Bearer ${readerToken}`);
    expect(likeRes.status).toBe(200);
    expect(likeRes.body.data.totalLikes).toBe(1);
    expect(likeRes.body.data.isLiked).toBe(true);

    // Duplicate like rejected
    const dupLikeRes = await request(app)
      .post(`/api/blogs/${blogId}/like`)
      .set('Authorization', `Bearer ${readerToken}`);
    expect(dupLikeRes.status).toBe(400);

    // Detail endpoint shows isLiked: true for reader
    const detailRes = await request(app)
      .get(`/api/blogs/${blogId}`)
      .set('Authorization', `Bearer ${readerToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.totalLikes).toBe(1);
    expect(detailRes.body.data.isLiked).toBe(true);

    // Unlike blog
    const unlikeRes = await request(app)
      .post(`/api/blogs/${blogId}/unlike`)
      .set('Authorization', `Bearer ${readerToken}`);
    expect(unlikeRes.status).toBe(200);
    expect(unlikeRes.body.data.totalLikes).toBe(0);
    expect(unlikeRes.body.data.isLiked).toBe(false);

    // Unlike again rejected
    const secondUnlike = await request(app)
      .post(`/api/blogs/${blogId}/unlike`)
      .set('Authorization', `Bearer ${readerToken}`);
    expect(secondUnlike.status).toBe(400);
  });

  it('creates, lists, updates, and deletes comments with ownership and admin moderation', async () => {
    const { token: authorToken } = await registerUser('b_author@example.com', 'Blog Author');
    const { token: commenterToken } = await registerUser('commenter@example.com', 'Commenter');
    const { token: strangerToken } = await registerUser('stranger@example.com', 'Stranger');

    const blogRes = await request(app)
      .post('/api/blogs')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({
        title: 'Blog For Comments',
        description: 'Testing full comment CRUD and moderation.',
        content: 'Full content for comment system testing.',
        publication: 'food',
        category: 'recipes',
      });
    const blogId = blogRes.body.data._id;

    // Empty comment rejected
    const invalidComment = await request(app)
      .post(`/api/blogs/${blogId}/comments`)
      .set('Authorization', `Bearer ${commenterToken}`)
      .send({ content: '' });
    expect(invalidComment.status).toBe(400);

    // Add comment
    const addRes = await request(app)
      .post(`/api/blogs/${blogId}/comments`)
      .set('Authorization', `Bearer ${commenterToken}`)
      .send({ content: 'Great article!' });
    expect(addRes.status).toBe(201);
    expect(addRes.body.data.author.name).toBe('Commenter');
    const commentId = addRes.body.data._id;

    // List comments
    const listRes = await request(app).get(`/api/blogs/${blogId}/comments`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(1);
    expect(listRes.body.meta.totalComments).toBe(1);

    // Stranger cannot update
    const forbiddenUpdate = await request(app)
      .put(`/api/comments/${commentId}`)
      .set('Authorization', `Bearer ${strangerToken}`)
      .send({ content: 'Edited by stranger' });
    expect(forbiddenUpdate.status).toBe(403);

    // Owner can update
    const ownerUpdate = await request(app)
      .put(`/api/comments/${commentId}`)
      .set('Authorization', `Bearer ${commenterToken}`)
      .send({ content: 'Updated insightful article!' });
    expect(ownerUpdate.status).toBe(200);
    expect(ownerUpdate.body.data.content).toBe('Updated insightful article!');

    // Stranger cannot delete
    const forbiddenDelete = await request(app)
      .delete(`/api/comments/${commentId}`)
      .set('Authorization', `Bearer ${strangerToken}`);
    expect(forbiddenDelete.status).toBe(403);

    // Admin can moderate (delete) any comment
    await User.create({
      name: 'Moderator',
      email: 'mod@example.com',
      password: 'ModPassword1',
      role: 'admin',
    });
    const modLogin = await request(app).post('/api/auth/login').send({
      email: 'mod@example.com',
      password: 'ModPassword1',
    });

    const modDelete = await request(app)
      .delete(`/api/comments/${commentId}`)
      .set('Authorization', `Bearer ${modLogin.body.data.token}`);
    expect(modDelete.status).toBe(200);

    // Invalid ObjectIds and missing blog return 400 / 404
    const badBlogId = await request(app).get('/api/blogs/invalid-id/comments');
    expect(badBlogId.status).toBe(400);

    const missingBlogComment = await request(app)
      .post('/api/blogs/507f1f77bcf86cd799439011/comments')
      .set('Authorization', `Bearer ${commenterToken}`)
      .send({ content: 'Hello' });
    expect(missingBlogComment.status).toBe(404);
  });
});

const request = require('supertest');
const { setupTestDB } = require('./setup');
const app = require('../app');
const User = require('../models/userModel');

setupTestDB();

describe('Authentication & User Management API', () => {
  const validUser = {
    name: 'Jane Doe',
    email: 'jane@example.com',
    password: 'Password123',
    bio: 'Backend engineer',
  };

  it('registers a new user, hashes password, and never returns password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.email).toBe(validUser.email);
    expect(res.body.data.user.password).toBeUndefined();

    const dbUser = await User.findOne({ email: validUser.email }).select('+password');
    expect(dbUser.password).not.toBe(validUser.password);
  });

  it('rejects duplicate email registration', async () => {
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app).post('/api/auth/register').send(validUser);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it('rejects registration with invalid email or weak password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'J',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(Array.isArray(res.body.errors)).toBe(true);
    expect(res.body.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('logs in with valid credentials and rejects invalid credentials', async () => {
    await request(app).post('/api/auth/register').send(validUser);

    const okRes = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: validUser.password,
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.token).toBeDefined();

    const badPassRes = await request(app).post('/api/auth/login').send({
      email: validUser.email,
      password: 'WrongPassword1',
    });
    expect(badPassRes.status).toBe(401);
    expect(badPassRes.body.success).toBe(false);
  });

  it('gets and updates logged-in user profile, and blocks unauthenticated access', async () => {
    const unauth = await request(app).get('/api/users/profile');
    expect(unauth.status).toBe(401);

    const reg = await request(app).post('/api/auth/register').send(validUser);
    const { token } = reg.body.data;

    const profileRes = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.email).toBe(validUser.email);

    const updateRes = await request(app)
      .put('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Jane Updated', bio: 'Senior Engineer' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Jane Updated');
    expect(updateRes.body.data.bio).toBe('Senior Engineer');
  });

  it('changes password and invalidates previous tokens', async () => {
    const reg = await request(app).post('/api/auth/register').send(validUser);
    const oldToken = reg.body.data.token;

    const changeRes = await request(app)
      .put('/api/users/change-password')
      .set('Authorization', `Bearer ${oldToken}`)
      .send({
        currentPassword: validUser.password,
        newPassword: 'NewPassword456',
      });

    expect(changeRes.status).toBe(200);
    const newToken = changeRes.body.data.token;
    expect(newToken).toBeDefined();

    const oldTokenAttempt = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(oldTokenAttempt.status).toBe(401);

    const newTokenAttempt = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${newToken}`);
    expect(newTokenAttempt.status).toBe(200);
  });

  it('invalidates token on logout', async () => {
    const reg = await request(app).post('/api/auth/register').send(validUser);
    const { token } = reg.body.data;

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/users/profile')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
  });

  it('enforces role-based authorization on admin routes', async () => {
    const reg = await request(app).post('/api/auth/register').send(validUser);
    const userToken = reg.body.data.token;

    const forbidden = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbidden.status).toBe(403);

    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'AdminPassword1',
      role: 'admin',
    });

    const loginAdmin = await request(app).post('/api/auth/login').send({
      email: admin.email,
      password: 'AdminPassword1',
    });

    const allowed = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${loginAdmin.body.data.token}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.length).toBe(2);
  });

  it('prevents role privilege escalation on registration and preserves special characters in passwords', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Escalation Tester',
      email: 'escalate@example.com',
      password: 'Pass<123>',
      role: 'admin',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.role).toBe('user');

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'escalate@example.com',
      password: 'Pass<123>',
    });
    expect(loginRes.status).toBe(200);
  });
});

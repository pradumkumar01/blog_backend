const fs = require('fs/promises');
const path = require('path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_super_secret_jwt_key_12345';
process.env.JWT_EXPIRES_IN = '1d';
process.env.STORAGE_PROVIDER = 'local';

const UPLOADS_DIR = path.resolve(__dirname, '..', 'uploads');

const setupTestDB = () => {
  let mongoServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterEach(async () => {
    if (mongoose.connection.readyState !== 1) return;
    const { collections } = mongoose.connection;
    for (const key of Object.keys(collections)) {
      await collections[key].deleteMany({});
    }
  });

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.connection.close();
    }
    if (mongoServer) {
      await mongoServer.stop();
      mongoServer = null;
    }
    await fs.rm(UPLOADS_DIR, { recursive: true, force: true });
  });
};

module.exports = { setupTestDB };

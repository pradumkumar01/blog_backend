const mongoose = require('mongoose');

const globalCache = global.__mongooseCache || { conn: null, promise: null };
global.__mongooseCache = globalCache;

/**
 * Connects to MongoDB using the configured MONGO_URI, caching the connection
 * across serverless invocations.
 */
const connectDB = async (uri = process.env.MONGO_URI) => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!uri) {
    throw new Error('MONGO_URI environment variable is not set');
  }

  if (!globalCache.promise) {
    globalCache.promise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 5000,
      })
      .then((conn) => {
        if (process.env.NODE_ENV !== 'test') {
          console.log(`Database Connected Successfully: ${conn.connection.host}`);
        }
        return conn;
      })
      .catch((error) => {
        globalCache.promise = null;
        console.error('Database Connection Failed:', error.message);
        throw error;
      });
  }

  globalCache.conn = await globalCache.promise;
  return globalCache.conn;
};

module.exports = connectDB;
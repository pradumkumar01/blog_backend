const mongoose = require('mongoose');

/**
 * Connects to MongoDB using the configured MONGO_URI.
 */
const connectDB = async (uri = process.env.MONGO_URI) => {
  try {
    const conn = await mongoose.connect(uri);
    if (process.env.NODE_ENV !== 'test') {
      console.log(`Database Connected Successfully: ${conn.connection.host}`);
    }
    return conn;
  } catch (error) {
    console.error('Database Connection Failed:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
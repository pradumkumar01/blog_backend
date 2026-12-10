const dotenv = require('dotenv');

dotenv.config();

const { validateEnv } = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');

const env = validateEnv();

const startServer = async () => {
  try {
    await connectDB(env.MONGO_URI);
    const server = app.listen(env.PORT, () => {
      console.log(`Server running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    });

    process.on('unhandledRejection', (err) => {
      console.error('Unhandled Rejection:', err.message);
      server.close(() => process.exit(1));
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
};

startServer();

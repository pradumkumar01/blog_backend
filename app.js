const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { sanitizeInput, apiLimiter, authLimiter } = require('./middleware/securityMiddleware');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');
const { UPLOADS_DIR } = require('./utils/imageStorage');
const { sendSuccess } = require('./utils/apiResponse');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const publicationRoutes = require('./routes/publicationRoutes');
const blogRoutes = require('./routes/blogRoutes');
const { commentRouter } = require('./routes/commentRoutes');

const app = express();

// Trust first proxy in production for accurate rate-limiting IP detection
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// Security HTTP headers (allow cross-origin image loading for frontend apps)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// CORS configuration from environment variable
const allowedOrigins = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.includes('*') ? '*' : allowedOrigins,
    credentials: !allowedOrigins.includes('*'),
  })
);

// Request body size limits
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Input sanitization (NoSQL injection & XSS)
app.use(sanitizeInput);

// Serve local uploaded images safely when using local storage
app.use('/uploads', express.static(UPLOADS_DIR));

// Rate limiting
app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter);

// Health check & root route
app.get('/', (_req, res) => {
  sendSuccess(res, 200, 'Blog API Running Successfully');
});

app.get('/api/health', (_req, res) => {
  sendSuccess(res, 200, 'API is healthy', {
    status: 'ok',
    uptime: process.uptime(),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    mongoUriConfigured: Boolean(process.env.MONGO_URI),
  });
});

// Ensure MongoDB is connected in serverless environments (e.g. Vercel) where app.js is the entry point
app.use('/api', async (_req, _res, next) => {
  if (process.env.NODE_ENV === 'test' || mongoose.connection.readyState === 1) {
    return next();
  }
  try {
    await connectDB(process.env.MONGO_URI);
    return next();
  } catch (err) {
    return next(err);
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/publications', publicationRoutes);
app.use('/api/blogs', blogRoutes);
app.use('/api/comments', commentRouter);

// 404 and centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

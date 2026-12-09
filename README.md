# Blog Backend API

A production-ready RESTful Blog Management API built with Node.js, Express 5, MongoDB, and Mongoose.

## Features

- **Authentication & Authorization**: JWT authentication, bcryptjs password hashing, token blacklist logout, password change token rotation, and Role-Based Access Control (`user`, `admin`).
- **Blog CRUD & Ownership**: Create, read, update, and delete blogs with strict author ownership checks and admin moderation.
- **Pagination, Search & Filtering**: Paginated listing with full metadata (`totalBlogs`, `currentPage`, `totalPages`, `limit`, `hasNextPage`, `hasPreviousPage`), keyword search, category/author/tags filtering, and sorting (`newest`, `oldest`, `popular`).
- **Configurable Image Upload**: Multer multipart handling supporting JPG, JPEG, PNG, and WebP with file size limits, unique filenames, and configurable storage (`local` or `cloudinary`) including automatic image replacement and deletion.
- **Likes & Comments**: Atomic like/unlike operations preventing duplicates, plus a dedicated `Comment` model with ownership and admin moderation.
- **Security & Validation**: Helmet headers, rate limiting, environment-configured CORS, request body size limits, NoSQL injection & XSS sanitization, Joi request validation, and centralized production-safe error handling.
- **Automated Testing**: Jest + Supertest integration suite backed by an isolated in-memory MongoDB instance.

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js v5
- **Database**: MongoDB + Mongoose
- **Auth & Security**: `jsonwebtoken`, `bcryptjs`, `helmet`, `express-rate-limit`, `cors`, `xss`
- **Validation**: `joi`
- **File Upload**: `multer`, `cloudinary`
- **Testing**: `jest`, `supertest`, `mongodb-memory-server`

## Installation & Running Locally

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env
   ```

   Update `.env` with your `MONGO_URI` and a strong `JWT_SECRET` (minimum 16 characters).

3. **Run the server**

   ```bash
   # Development (with nodemon)
   npm run dev

   # Production
   npm start
   ```

4. **Run automated tests**

   ```bash
   npm test
   ```

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `PORT` | No | `5000` | HTTP server port |
| `MONGO_URI` | Yes (non-test) | — | MongoDB connection string |
| `JWT_SECRET` | Yes | — | Secret key for signing JWTs (min 16 chars) |
| `JWT_EXPIRES_IN` | No | `7d` | JWT expiration duration |
| `CORS_ORIGIN` | No | `*` | Allowed origins (comma-separated or `*`) |
| `STORAGE_PROVIDER` | No | `local` | `local` or `cloudinary` |
| `MAX_FILE_SIZE_MB` | No | `5` | Max upload size in MB (max 20) |
| `CLOUDINARY_CLOUD_NAME` | If `cloudinary` | — | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | If `cloudinary` | — | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | If `cloudinary` | — | Cloudinary API secret |

## Authentication

Include the JWT returned from `/api/auth/register` or `/api/auth/login` in the `Authorization` header:

```
Authorization: Bearer <your_jwt_token>
```

## API Endpoints

### Health
- `GET /` — API welcome message
- `GET /api/health` — Health status and uptime

### Auth (`/api/auth`)
- `POST /api/auth/register` — Register a new user
- `POST /api/auth/login` — Login and receive JWT
- `POST /api/auth/logout` — Invalidate current JWT (Auth required)

### Users (`/api/users`)
- `GET /api/users/profile` — Get logged-in user profile (Auth required)
- `PUT /api/users/profile` — Update logged-in user profile (Auth required)
- `PUT /api/users/change-password` — Change password and rotate token (Auth required)
- `GET /api/users` — List all users (Admin only)
- `GET /api/users/:id` — Get user by ID (Admin only)

### Blogs (`/api/blogs`)
- `GET /api/blogs` — List blogs with pagination, search, filters, and sorting
  - Query params: `page`, `limit`, `search`, `category`, `author`, `tags`, `sort` (`newest` | `oldest` | `popular`)
- `GET /api/blogs/:id` — Get single blog by ID
- `POST /api/blogs` — Create a blog (`multipart/form-data` or JSON, Auth required)
- `PUT /api/blogs/:id` — Update a blog (Owner or Admin)
- `DELETE /api/blogs/:id` — Delete a blog and its image/comments (Owner or Admin)
- `POST /api/blogs/:id/like` — Like a blog (Auth required)
- `POST /api/blogs/:id/unlike` — Unlike a blog (Auth required)
- `DELETE /api/blogs/:id/like` — Unlike a blog (Auth required)

### Comments (`/api/blogs/:blogId/comments` & `/api/comments`)
- `GET /api/blogs/:blogId/comments` — Get paginated comments for a blog
- `POST /api/blogs/:blogId/comments` — Add a comment to a blog (Auth required)
- `PUT /api/comments/:id` — Update own comment (Owner or Admin)
- `DELETE /api/comments/:id` — Delete comment (Owner or Admin)

## Postman-Compatible Request & Response Examples

### 1. Register User
**Request:** `POST /api/auth/register` (`application/json`)
```json
{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "password": "Password123",
  "bio": "Backend engineer"
}
```
**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "_id": "664f1b2c9a1234567890abcd",
      "name": "Jane Doe",
      "email": "jane@example.com",
      "role": "user",
      "bio": "Backend engineer",
      "avatar": "",
      "createdAt": "2026-12-09T09:00:00.000Z"
    },
    "token": "eyJhbGciOiJIUzI1NiIs..."
  }
}
```

### 2. Create Blog with Image Upload
**Request:** `POST /api/blogs` (`multipart/form-data`)
- Header: `Authorization: Bearer <token>`
- Form-data fields:
  - `title` (Text): `"Production Node.js Guide"`
  - `description` (Text): `"Step-by-step guide to building production APIs."`
  - `category` (Text): `"technology"`
  - `tags` (Text): `"nodejs,express,mongodb"`
  - `image` (File): `cover.png` (JPG, JPEG, PNG, or WebP, max 5MB)

**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Blog created successfully",
  "data": {
    "_id": "664f1c009a1234567890abce",
    "title": "Production Node.js Guide",
    "description": "Step-by-step guide to building production APIs.",
    "author": {
      "_id": "664f1b2c9a1234567890abcd",
      "name": "Jane Doe",
      "email": "jane@example.com",
      "role": "user"
    },
    "image": "/uploads/blog-1700000000000-uuid.png",
    "category": "technology",
    "tags": ["nodejs", "express", "mongodb"],
    "totalLikes": 0,
    "isLiked": false
  }
}
```

### 3. Paginated Search & Filter
**Request:** `GET /api/blogs?page=1&limit=10&search=node&category=technology&sort=newest`

**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Blogs fetched successfully",
  "data": [],
  "meta": {
    "totalBlogs": 0,
    "currentPage": 1,
    "totalPages": 0,
    "limit": 10,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```

### 4. Error Response Example
**Response (`400 Bad Request`):**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    {
      "field": "title",
      "message": "Title must be at least 3 characters"
    }
  ]
}
```

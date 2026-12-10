# CodeCanvas Multi-Publication Blog Backend API

A production-ready, multi-publication RESTful Blog Management API built with Node.js, Express 5, MongoDB, and Mongoose. Powers **4 independent frontend publications** (**Travel**, **Food**, **Yoga**, **Tech**) through one shared backend, one MongoDB database, one authentication system, and one centralized publishing CMS.

## Supported Publications & Categories

Defined in [config/publications.js](file:///Users/pradum/Desktop/blog_backend/config/publications.js):

| Publication | Slug | Categories |
| --- | --- | --- |
| **Travel** | `travel` | `destinations`, `travel-guides`, `adventure`, `hotels`, `travel-tips` |
| **Food** | `food` | `recipes`, `world-cuisines`, `healthy-food`, `cooking-tips`, `food-culture` |
| **Yoga** | `yoga` | `asanas`, `meditation`, `breathwork`, `mindfulness`, `wellness` |
| **Tech** | `tech` | `flutter`, `dart`, `react-js`, `node-js`, `ui-ux`, `widgets`, `widget-lifecycle` |

## Features

- **Multi-Publication Isolation**: Every blog belongs to one validated publication (`travel`, `food`, `yoga`, `tech`) with publication-specific category validation and isolated `relatedArticles`.
- **Publication Management APIs**: Metadata, category lists, and real-time MongoDB aggregation statistics per publication.
- **Authentication & Authorization**: JWT authentication, `bcryptjs` password hashing, token blacklist logout, password-change token rotation, Role-Based Access Control (`user`, `admin`), and optional per-user `assignedPublications`.
- **Blog CRUD, Search & Pagination**: Paginated listing with `pagination` metadata, keyword search across `title`, `description`, and `content`, filtering by `publication`, `category`, `author`, `tags`, and sorting (`newest`, `oldest`, `popular`).
- **Reading Time & Author Metadata**: Dynamic reading time calculation (`READING_WPM`, default `200`) and safe author metadata (`name`, `avatar`, `bio`, `role`).
- **Configurable Image Upload**: Multer multipart handling with magic-byte signature verification (`JPG`, `JPEG`, `PNG`, `WebP`) and configurable storage (`local` or `cloudinary`) with automatic cleanup.
- **Likes & Comments**: Atomic like/unlike operations and a dedicated `Comment` model with ownership and admin moderation.
- **Database Migration**: Idempotent migration script ([migrations/migratePublications.js](file:///Users/pradum/Desktop/blog_backend/migrations/migratePublications.js)) with dry-run and rollback support.

## Installation & Running Locally

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   ```bash
   cp .env.example .env
   ```

3. **Run the server**

   ```bash
   # Development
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
| `READING_WPM` | No | `200` | Average reading speed (words per minute) |
| `DEFAULT_MIGRATION_PUBLICATION` | No | — | Optional fallback publication for ambiguous legacy blogs |
| `CLOUDINARY_CLOUD_NAME` | If `cloudinary` | — | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | If `cloudinary` | — | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | If `cloudinary` | — | Cloudinary API secret |

## Database Migration

To migrate existing blog documents that do not have a `publication` field:

```bash
# Preview changes without modifying the database
node migrations/migratePublications.js --dry-run

# Run migration (skips ambiguous records unless --default is provided)
npm run migrate:publications

# Run migration with an explicit fallback for ambiguous records
node migrations/migratePublications.js --default=tech

# Rollback migrated documents
npm run migrate:publications:rollback
```

## API Endpoints

### Publications (`/api/publications`)
- `GET /api/publications` — List all publications and their metadata
- `GET /api/publications/:slug` — Get single publication configuration
- `GET /api/publications/:slug/categories` — Get categories for a publication
- `GET /api/publications/:slug/stats` — Get live stats (`totalArticles`, `totalPublishedArticles`, `totalLikes`, `totalAuthors`, `latestPublicationDate`)

### Auth & Users (`/api/auth`, `/api/users`)
- `POST /api/auth/register` — Register user
- `POST /api/auth/login` — Login and receive JWT
- `POST /api/auth/logout` — Invalidate current JWT (Auth)
- `GET /api/users/profile` — Get logged-in user profile (Auth)
- `PUT /api/users/profile` — Update `name`, `bio`, `avatar` (Auth)
- `PUT /api/users/change-password` — Change password and rotate token (Auth)
- `GET /api/users` — List users with pagination (Admin)
- `GET /api/users/:id` — Get user by ID (Admin)
- `PATCH /api/users/:id/publications` — Assign `assignedPublications` for an author (Admin)

### Blogs (`/api/blogs`)
- `GET /api/blogs?publication=tech&category=flutter&tags=dart&search=widget&page=1&limit=12&sort=newest`
- `GET /api/blogs/:id` — Get article details, `readingTime`, `publicationInfo`, `totalLikes`, `isLiked`, and `relatedArticles` (isolated to the same publication)
- `POST /api/blogs` — Create article (`title`, `description`, `content`, `publication`, `category`, `tags`, optional `image`) (Auth)
- `PUT /api/blogs/:id` — Update article (Owner or Admin)
- `DELETE /api/blogs/:id` — Delete article, image, and comments (Owner or Admin)

### Likes & Comments
- `POST /api/blogs/:id/like` — Like article (Auth)
- `POST /api/blogs/:id/unlike` / `DELETE /api/blogs/:id/like` — Unlike article (Auth)
- `GET /api/blogs/:blogId/comments` — List paginated comments
- `POST /api/blogs/:blogId/comments` — Add comment (Auth)
- `PUT /api/comments/:id` — Update comment (Owner or Admin)
- `DELETE /api/comments/:id` — Delete comment (Owner or Admin)

## Postman Example: Create Publication Article

**Request:** `POST /api/blogs` (`application/json` or `multipart/form-data`)
- Header: `Authorization: Bearer <token>`
```json
{
  "title": "Best Places to Visit in Japan",
  "description": "A complete travel guide to Japan.",
  "content": "Full article content covering Kyoto, Tokyo, and Osaka...",
  "publication": "travel",
  "category": "destinations",
  "tags": ["japan", "travel", "adventure"]
}
```

const Blog = require('../models/blogModel');
const Comment = require('../models/commentModel');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/apiResponse');
const { saveBlogImage, deleteBlogImage } = require('../utils/imageStorage');
const { calculateReadingTime } = require('../utils/readingTime');
const {
  getPublication,
  normalizeSlug,
} = require('../config/publications');
const { isActiveCategoryForPublication } = require('../utils/categoryService');

const AUTHOR_POPULATE_FIELDS = 'name bio avatar role';

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeTags = (tags) => {
  if (!tags) return [];
  const rawList = Array.isArray(tags) ? tags : String(tags).split(',');
  return [...new Set(rawList.map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
};

const normalizeRecipe = (rawRecipe) => {
  if (rawRecipe === undefined) return undefined;
  if (rawRecipe === null || rawRecipe === '') return null;
  const parsed = typeof rawRecipe === 'string' ? JSON.parse(rawRecipe) : rawRecipe;
  if (!parsed || typeof parsed !== 'object') return null;

  const prep =
    parsed.preparationTime !== undefined ? Number(parsed.preparationTime) : undefined;
  const cook =
    parsed.cookingTime !== undefined ? Number(parsed.cookingTime) : undefined;
  const total =
    parsed.totalTime !== undefined
      ? Number(parsed.totalTime)
      : prep !== undefined || cook !== undefined
        ? (prep || 0) + (cook || 0)
        : undefined;

  return {
    ...(prep !== undefined ? { preparationTime: prep } : {}),
    ...(cook !== undefined ? { cookingTime: cook } : {}),
    ...(total !== undefined ? { totalTime: total } : {}),
    ...(parsed.servings !== undefined ? { servings: Number(parsed.servings) } : {}),
    ...(parsed.difficulty ? { difficulty: String(parsed.difficulty).toLowerCase() } : {}),
    ingredients: Array.isArray(parsed.ingredients)
      ? parsed.ingredients.map((ing) => ({
          name: String(ing.name).trim(),
          quantity: ing.quantity ? String(ing.quantity).trim() : '',
        }))
      : [],
    instructions: Array.isArray(parsed.instructions)
      ? parsed.instructions.map((inst, idx) => ({
          step: inst.step ? Number(inst.step) : idx + 1,
          description: String(inst.description).trim(),
        }))
      : [],
  };
};

const formatBlogResponse = (blogDoc, currentUserId) => {
  const blog = typeof blogDoc.toJSON === 'function' ? blogDoc.toJSON() : { ...blogDoc };
  const likesArray = Array.isArray(blog.likes) ? blog.likes : [];
  const isLiked = currentUserId
    ? likesArray.some((id) => id.toString() === currentUserId.toString())
    : false;
  delete blog.likes;

  const readingTime = calculateReadingTime(blog.content || blog.description);
  const publicationInfo = getPublication(blog.publication);

  return {
    ...blog,
    publicationInfo,
    readingTime,
    totalLikes: blog.likesCount ?? likesArray.length,
    isLiked,
  };
};

const ensureAuthorPublicationPermission = (user, publicationSlug) => {
  if (user.role === 'admin') return;
  if (
    Array.isArray(user.assignedPublications) &&
    user.assignedPublications.length > 0 &&
    !user.assignedPublications.includes(publicationSlug)
  ) {
    throw new AppError(
      `You are not assigned to publish in the '${publicationSlug}' publication`,
      403
    );
  }
};

/**
 * GET /api/blogs
 * Lists blogs with publication isolation, pagination, search, filtering, and sorting.
 */
const getAllBlogs = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      publication,
      search,
      category,
      author,
      tags,
      sort = 'newest',
    } = req.query;

    const pageNum = Number(page);
    const limitNum = Number(limit);
    const filter = {};

    if (publication) {
      filter.publication = normalizeSlug(publication);
    }

    if (search) {
      const safeRegex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { title: safeRegex },
        { description: safeRegex },
        { content: safeRegex },
      ];
    }

    if (category) {
      filter.category = normalizeSlug(category);
    }

    if (author) {
      filter.author = author;
    }

    if (tags) {
      const tagList = normalizeTags(tags);
      if (tagList.length > 0) {
        filter.tags = { $in: tagList };
      }
    }

    let sortOption = { createdAt: -1 };
    if (sort === 'oldest') {
      sortOption = { createdAt: 1 };
    } else if (sort === 'popular' || sort === 'popularity') {
      sortOption = { likesCount: -1, createdAt: -1 };
    }

    const skip = (pageNum - 1) * limitNum;

    const [blogs, totalBlogs] = await Promise.all([
      Blog.find(filter)
        .populate('author', AUTHOR_POPULATE_FIELDS)
        .sort(sortOption)
        .skip(skip)
        .limit(limitNum),
      Blog.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(totalBlogs / limitNum) || 0;
    const currentUserId = req.user?._id;
    const formattedBlogs = blogs.map((b) => formatBlogResponse(b, currentUserId));

    return sendSuccess(res, 200, 'Blogs fetched successfully', formattedBlogs, null, {
      totalBlogs,
      currentPage: pageNum,
      totalPages,
      limit: limitNum,
      hasNextPage: pageNum < totalPages,
      hasPreviousPage: pageNum > 1,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/blogs/:id
 * Fetches a single blog with publication info, reading time, like status,
 * and related articles strictly isolated to the same publication.
 */
const getSingleBlog = async (req, res, next) => {
  try {
    const blog = await Blog.findById(req.params.id).populate('author', AUTHOR_POPULATE_FIELDS);
    if (!blog) {
      return next(new AppError('Blog not found', 404));
    }

    const relatedFilter = {
      publication: blog.publication,
      _id: { $ne: blog._id },
    };

    const relatedOr = [{ category: blog.category }];
    if (Array.isArray(blog.tags) && blog.tags.length > 0) {
      relatedOr.push({ tags: { $in: blog.tags } });
    }

    let relatedDocs = await Blog.find({ ...relatedFilter, $or: relatedOr })
      .populate('author', AUTHOR_POPULATE_FIELDS)
      .sort({ createdAt: -1 })
      .limit(4);

    if (relatedDocs.length < 4) {
      const excludeIds = [blog._id, ...relatedDocs.map((d) => d._id)];
      const fallbackDocs = await Blog.find({
        publication: blog.publication,
        _id: { $nin: excludeIds },
      })
        .populate('author', AUTHOR_POPULATE_FIELDS)
        .sort({ createdAt: -1 })
        .limit(4 - relatedDocs.length);
      relatedDocs = [...relatedDocs, ...fallbackDocs];
    }

    const currentUserId = req.user?._id;
    const formatted = formatBlogResponse(blog, currentUserId);
    const relatedArticles = relatedDocs.map((doc) => formatBlogResponse(doc, currentUserId));

    return sendSuccess(res, 200, 'Blog fetched successfully', {
      ...formatted,
      relatedArticles,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/blogs
 * Creates a new blog owned by the authenticated user within a valid publication.
 */
const createBlog = async (req, res, next) => {
  try {
    const { title, description, content, publication, category, tags, recipe } = req.body;
    const normalizedPub = normalizeSlug(publication);
    const normalizedCategory = normalizeSlug(category);
    const normalizedRecipe = normalizeRecipe(recipe);

    ensureAuthorPublicationPermission(req.user, normalizedPub);

    const isValidCat = await isActiveCategoryForPublication(
      normalizedPub,
      normalizedCategory
    );
    if (!isValidCat) {
      return next(
        new AppError('Validation failed', 400, [
          {
            field: 'category',
            message: `Category '${normalizedCategory}' is not valid for publication '${normalizedPub}'`,
          },
        ])
      );
    }

    let imageData = { url: '', publicId: '' };
    if (req.file) {
      imageData = await saveBlogImage(req.file);
    }

    let blog;
    try {
      blog = await Blog.create({
        title,
        description,
        content,
        author: req.user._id,
        publication: normalizedPub,
        image: imageData.url,
        imagePublicId: imageData.publicId,
        category: normalizeSlug(category),
        tags: normalizeTags(tags),
        ...(normalizedRecipe ? { recipe: normalizedRecipe } : {}),
      });
    } catch (dbErr) {
      if (imageData.publicId) {
        await deleteBlogImage(imageData.publicId).catch(() => {});
      }
      throw dbErr;
    }

    await blog.populate('author', AUTHOR_POPULATE_FIELDS);

    return sendSuccess(
      res,
      201,
      'Blog created successfully',
      formatBlogResponse(blog, req.user._id)
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/blogs/:id
 * Updates an existing blog (owner or admin only), enforcing publication-category consistency.
 */
const updateBlog = async (req, res, next) => {
  try {
    const blog = await Blog.findById(req.params.id).select('+imagePublicId');
    if (!blog) {
      return next(new AppError('Blog not found', 404));
    }

    const isOwner = blog.author.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return next(new AppError('You do not have permission to update this blog', 403));
    }

    const { title, description, content, publication, category, tags, recipe } = req.body;
    const hasBodyUpdates =
      title !== undefined ||
      description !== undefined ||
      content !== undefined ||
      publication !== undefined ||
      category !== undefined ||
      tags !== undefined ||
      recipe !== undefined;

    if (!hasBodyUpdates && !req.file) {
      return next(new AppError('Please provide at least one field or image to update', 400));
    }

    const effectivePublication =
      publication !== undefined ? normalizeSlug(publication) : blog.publication;
    const effectiveCategory =
      category !== undefined ? normalizeSlug(category) : blog.category;

    if (publication !== undefined) {
      ensureAuthorPublicationPermission(req.user, effectivePublication);
    }

    if (!(await isActiveCategoryForPublication(effectivePublication, effectiveCategory))) {
      return next(
        new AppError('Validation failed', 400, [
          {
            field: 'category',
            message: `Category '${effectiveCategory}' is not valid for publication '${effectivePublication}'`,
          },
        ])
      );
    }

    let newlyUploaded = null;
    const oldPublicId = blog.imagePublicId;
    if (req.file) {
      newlyUploaded = await saveBlogImage(req.file);
      blog.image = newlyUploaded.url;
      blog.imagePublicId = newlyUploaded.publicId;
    }

    if (title !== undefined) blog.title = title;
    if (description !== undefined) blog.description = description;
    if (content !== undefined) blog.content = content;
    blog.publication = effectivePublication;
    blog.category = effectiveCategory;
    if (tags !== undefined) blog.tags = normalizeTags(tags);
    if (recipe !== undefined) {
      const normalizedRecipe = normalizeRecipe(recipe);
      blog.recipe = normalizedRecipe === null ? undefined : normalizedRecipe;
    }

    try {
      await blog.save();
    } catch (dbErr) {
      if (newlyUploaded?.publicId) {
        await deleteBlogImage(newlyUploaded.publicId).catch(() => {});
      }
      throw dbErr;
    }

    if (newlyUploaded && oldPublicId) {
      await deleteBlogImage(oldPublicId);
    }
    await blog.populate('author', AUTHOR_POPULATE_FIELDS);

    return sendSuccess(
      res,
      200,
      'Blog updated successfully',
      formatBlogResponse(blog, req.user._id)
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/blogs/:id
 * Deletes a blog (owner or admin only) along with its image and comments.
 */
const deleteBlog = async (req, res, next) => {
  try {
    const blog = await Blog.findById(req.params.id).select('+imagePublicId');
    if (!blog) {
      return next(new AppError('Blog not found', 404));
    }

    const isOwner = blog.author.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return next(new AppError('You do not have permission to delete this blog', 403));
    }

    if (blog.imagePublicId) {
      await deleteBlogImage(blog.imagePublicId);
    }

    await Comment.deleteMany({ blog: blog._id });
    await blog.deleteOne();

    return sendSuccess(res, 200, 'Blog deleted successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/blogs/:id/like
 * Atomically likes a blog and prevents duplicate likes.
 */
const likeBlog = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updated = await Blog.findOneAndUpdate(
      { _id: req.params.id, likes: { $ne: userId } },
      { $addToSet: { likes: userId }, $inc: { likesCount: 1 } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      const exists = await Blog.exists({ _id: req.params.id });
      if (!exists) {
        return next(new AppError('Blog not found', 404));
      }
      return next(new AppError('You have already liked this blog', 400));
    }

    return sendSuccess(res, 200, 'Blog liked successfully', {
      blogId: updated._id,
      totalLikes: updated.likesCount,
      isLiked: true,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/blogs/:id/unlike
 * Atomically removes the current user's like from a blog.
 */
const unlikeBlog = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const updated = await Blog.findOneAndUpdate(
      { _id: req.params.id, likes: userId },
      { $pull: { likes: userId }, $inc: { likesCount: -1 } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      const exists = await Blog.exists({ _id: req.params.id });
      if (!exists) {
        return next(new AppError('Blog not found', 404));
      }
      return next(new AppError('You have not liked this blog', 400));
    }

    return sendSuccess(res, 200, 'Blog unliked successfully', {
      blogId: updated._id,
      totalLikes: updated.likesCount,
      isLiked: false,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getAllBlogs,
  getSingleBlog,
  createBlog,
  updateBlog,
  deleteBlog,
  likeBlog,
  unlikeBlog,
};

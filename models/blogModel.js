const mongoose = require('mongoose');
const { PUBLICATION_SLUGS } = require('../config/publications');

const blogSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
    },
    content: {
      type: String,
      default: '',
      trim: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Author is required'],
    },
    publication: {
      type: String,
      required: [true, 'Publication is required'],
      enum: {
        values: PUBLICATION_SLUGS,
        message: `Publication must be one of: ${PUBLICATION_SLUGS.join(', ')}`,
      },
      lowercase: true,
      trim: true,
    },
    image: {
      type: String,
      default: '',
    },
    imagePublicId: {
      type: String,
      default: '',
      select: false,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      lowercase: true,
      trim: true,
    },
    tags: {
      type: [String],
      default: [],
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    likesCount: {
      type: Number,
      default: 0,
    },
    recipe: {
      type: new mongoose.Schema(
        {
          preparationTime: { type: Number, min: 0 },
          cookingTime: { type: Number, min: 0 },
          totalTime: { type: Number, min: 0 },
          servings: { type: Number, min: 1 },
          difficulty: {
            type: String,
            enum: ['easy', 'medium', 'hard'],
            lowercase: true,
            trim: true,
          },
          ingredients: [
            {
              _id: false,
              name: { type: String, required: true, trim: true },
              quantity: { type: String, trim: true, default: '' },
            },
          ],
          instructions: [
            {
              _id: false,
              step: { type: Number, required: true, min: 1 },
              description: { type: String, required: true, trim: true },
            },
          ],
        },
        { _id: false }
      ),
      default: undefined,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        delete ret.imagePublicId;
        return ret;
      },
    },
  }
);

// Query-driven compound indexes for multi-publication isolation, filtering, and sorting
blogSchema.index({ publication: 1, createdAt: -1 });
blogSchema.index({ publication: 1, category: 1, createdAt: -1 });
blogSchema.index({ publication: 1, tags: 1 });
blogSchema.index({ publication: 1, likesCount: -1, createdAt: -1 });
blogSchema.index({ author: 1, createdAt: -1 });
blogSchema.index({ title: 'text', description: 'text', content: 'text' });

module.exports = mongoose.model('Blog', blogSchema);

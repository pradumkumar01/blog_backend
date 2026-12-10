const mongoose = require('mongoose');
const { PUBLICATION_SLUGS } = require('../config/publications');

const categorySchema = new mongoose.Schema(
  {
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
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: [2, 'Category name must be at least 2 characters'],
      maxlength: [60, 'Category name cannot exceed 60 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      lowercase: true,
      trim: true,
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Category slug may only contain lowercase letters, numbers, and hyphens',
      ],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

categorySchema.index({ publication: 1, slug: 1 }, { unique: true });
categorySchema.index(
  { publication: 1, name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);
categorySchema.index({ publication: 1, isActive: 1, order: 1 });

module.exports = mongoose.model('Category', categorySchema);

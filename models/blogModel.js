const mongoose = require('mongoose');
const { type } = require('node:os');

const blogSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
    },
    description: {
      type: String,
      required: [true, "Description is required"],
    },

    author: {
      type: String,
      required: [true, "Author is required"],
    },

    image: {
      type: String,
     default:'',
    },
    category : {
      type : String,
      default:'general',
    },
    tags: {
      type: [String],
      default:[],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Blog", blogSchema);
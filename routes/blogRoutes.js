const express = require('express');
const router = express.Router();

const {
  getAllBlogs,
  getSingleBlog,
  createBlog,
}= require("../controllers/blogController");

// Get All Blogs
router.get("/getAllBlogs",getAllBlogs);

// Get Single Blog
router.get("/getAllBlogs/:id",getSingleBlog);

// Create Blog
router.post("/create",createBlog);

module.exports = router;
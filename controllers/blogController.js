const Blog = require("../models/blogModel");

//Get All Blogs
const getAllBlogs = async(req, res)=>{
  try{
    const blogs = await Blog.find().sort({createdAt: -1});

    res.status(200).json({
      success: true,
      count: blogs.length,
      message : "Bloig fetched successfully",
      data : blogs,
    });

  }catch(error){
    res.status(500).json(
      {
        success : false,
        message : "Falied to fetch blogs",
        error : error.message,
      }
    );
};
}

//Get Single Blog
const getSingleBlog = async(req, res)=>{
  try{
    const blog = await Blog.findById(req.params.id);

    if(!blog){
      return res.status(404).json({
        success: false,
        message: "Blog not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Blog fetched successfully",
      data : blog,
    });
  }
  catch(error){
    res.status(500).json({
      success: false,
      message: "Falied to fetch blog",
      error: error.message,
    });
  }
}

//Create Blog 
const createBlog = async(req,res)=>{
  try{
    const {
      title,
      description,
      author,
      image,
      category,
      tags,

    }=req.body;

    //Validation
    if(!title || !description || !author){
      return res.status(400).json({
        success : false,
        message : "Title, description and author are required",
      });
    }

    const newBlog = await Blog.create({
      title,
      description,
      author,
      image,
      category,
      tags,
    });

    res.status(201).json({
      success: true,
      message: "Blog created successfully",
      data : newBlog,
    });
  }
  catch(error){
    res.status(500).json({
      success: false,
      message : "Failed to create  blog",
      error: error.message,
    });
  }
};

module.exports = {
  getAllBlogs,
  getSingleBlog,
  createBlog,
}
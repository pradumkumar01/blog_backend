const express = require('express');
const dotenv =require('dotenv');
const cors = require('cors');
const connectDB = require('./config/db');

dotenv.config();
connectDB();

const app = express();

// Middlewares
app.use(express.json());
app.use(cors());

// Routes
app.use("/api/blogs", require("./routes/blogRoutes"));


// Default Route
app.get("/",(req,res)=>{
  res.send("Blog API Running Successfully");
});

// Server
const PORT = process.env.PORT || 5000;

app.listen(PORT, ()=>{
  console.log(`Server is running on port ${PORT}`);
});
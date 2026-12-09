const cloudinary = require('cloudinary').v2;

let isConfigured = false;

/**
 * Lazily configures Cloudinary SDK from environment variables.
 */
const configureCloudinary = () => {
  if (isConfigured) return cloudinary;
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  isConfigured = true;
  return cloudinary;
};

/**
 * Uploads an image buffer to Cloudinary under the blog_images folder.
 * @param {Buffer} buffer
 * @param {string} filename
 * @returns {Promise<{ url: string, publicId: string }>}
 */
const uploadToCloudinary = (buffer, filename) => {
  const client = configureCloudinary();
  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder: 'blog_images',
        public_id: filename,
        resource_type: 'image',
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );
    stream.end(buffer);
  });
};

/**
 * Deletes an image from Cloudinary by its public ID.
 * @param {string} publicId
 */
const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return;
  const client = configureCloudinary();
  await client.uploader.destroy(publicId);
};

module.exports = {
  configureCloudinary,
  uploadToCloudinary,
  deleteFromCloudinary,
};

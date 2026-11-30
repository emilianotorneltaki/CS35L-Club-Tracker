
import multer from 'multer';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export const uploadImages = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 10,
  },

  fileFilter(req, file, callback) {
    const allowedTypes = ['image/jpeg', 'image/png'];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(
        new Error('Only JPG and PNG images are allowed.')
      );
    }

    callback(null, true);
  },
}).array('images', 10);

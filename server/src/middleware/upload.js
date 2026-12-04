import multer from 'multer';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

export const uploadImages = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 10,
  },

  // Actual image signatures are validated in the club upload route.
}).array('images', 10);

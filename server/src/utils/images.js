import sharp from 'sharp';

// XSS hardening: decode an uploaded image and write a brand-new file from its
// pixels only (like the logos in SH6). Anything hidden in the original file is
// left behind: a script appended to a valid image (a "polyglot" file), extra
// chunks, and EXIF metadata such as GPS location.
// `extension` is 'jpg' or 'png', from the file's real signature. Throws if the
// file isn't a readable image.
export async function reencodeImage(buffer, extension) {
  // rotate() applies the EXIF orientation to the pixels first, so photos stay
  // upright once the EXIF data is gone.
  const image = sharp(buffer).rotate();
  return extension === 'png'
    ? image.png().toBuffer()
    : image.jpeg({ quality: 85 }).toBuffer();
}

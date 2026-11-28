import multer from 'multer';
import { resolve } from 'node:dns';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const UPLOADS_DIR = fileURLToPath(new URL('../../uploads', import.meta.url));
export const LOGO_DIR = path.join(UPLOADS_DIR, 'logos');

// 2MB limit
const MAX_SIZE = 2 * 1024 * 1024;

// Keep file in memory so nothing passes through the disk without further checks.
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SIZE, files: 1 },
}).single('logo');

// Use await for async function multer
export function parseLogo(req, res) {
    return new Promise((resolve) => upload(req, res, resolve));
}

// Identify filetype
export function detectImageType(buffer) {
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG)) return 'png';
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
    return null;
}
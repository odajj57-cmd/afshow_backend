'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const config = require('../config');
const { ApiError } = require('../errors');

fs.mkdirSync(config.uploadDir, { recursive: true });

const ALLOWED_TYPES = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/heic': '.heic',
    'application/pdf': '.pdf',
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, config.uploadDir),
    // اسم الملف بيتولد على السيرفر، فمفيش خطر path traversal من اسم العميل
    filename: (req, file, cb) => {
        const ext = ALLOWED_TYPES[file.mimetype] || path.extname(file.originalname).toLowerCase();
        const unique = `${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}`;
        cb(null, `${unique}${ext}`);
    },
});

const upload = multer({
    storage,
    limits: {
        fileSize: config.uploadMaxMb * 1024 * 1024,
        files: config.uploadMaxFiles,
    },

    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const byExt = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.pdf'].includes(ext);
        if (!ALLOWED_TYPES[file.mimetype] && !byExt) {
            return cb(new ApiError(400, 'UNSUPPORTED_FILE', 'نوع الملف غير مدعوم. المسموح: صور JPG/PNG/WEBP أو PDF'));
        }
        cb(null, true);
    },

});

// الملفات بتتحفظ كمسار نسبي في الداتابيز
function fileUrl(file) {
    return `/uploads/${file.filename}`;
}

function fileRecord(file, docType = 'other') {
    return {
        doc_type: docType,
        file_path: fileUrl(file),
        original_name: file.originalname,
        mime_type: file.mimetype,
        size_bytes: file.size,
    };
}

async function removeUpload(filePath) {
    if (!filePath) return;
    const name = path.basename(filePath);
    try {
        await fs.promises.unlink(path.join(config.uploadDir, name));
    } catch {
        // الملف مش موجود أصلاً - مش مشكلة
    }
}

module.exports = { upload, fileUrl, fileRecord, removeUpload, ALLOWED_TYPES };
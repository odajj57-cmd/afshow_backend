'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const config = require('../config');
const { ApiError } = require('../errors');

fs.mkdirSync(config.uploadDir, { recursive: true });

const EXTENSIONS_BY_MIME = {
    'image/jpeg': ['.jpg', '.jpeg'],
    'image/png': ['.png'],
    'image/webp': ['.webp'],
    'image/heic': ['.heic'],
    'application/pdf': ['.pdf'],
};

const ALLOWED_TYPES = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/heic': '.heic',
    'application/pdf': '.pdf',
};

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.pdf'];

const MIME_ALIASES = {
    'image/jpg': 'image/jpeg',
    'image/pjpeg': 'image/jpeg',
    'image/x-png': 'image/png',
    'image/x-webp': 'image/webp',
    'image/heif': 'image/heic',
    'image/heif-sequence': 'image/heic',
    'application/x-pdf': 'application/pdf',
};

const GENERIC_MIMES = ['application/octet-stream', 'binary/octet-stream', ''];

function canonicalMime(value) {
    const raw = String(value || '').toLowerCase().split(';')[0].trim();
    return MIME_ALIASES[raw] || raw;
}

function extensionFor(file) {
    const given = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_EXTENSIONS.includes(given)) return given;
    const canonical = canonicalMime(file.mimetype);
    return ALLOWED_TYPES[canonical] || given;
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, config.uploadDir),

    filename: (req, file, cb) => {
        const ext = extensionFor(file);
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
        if (!ALLOWED_EXTENSIONS.includes(ext)) {
            return cb(
                new ApiError(
                    400,
                    'UNSUPPORTED_FILE',
                    'امتداد الملف غير مدعوم. المسموح: jpg, jpeg, png, webp, heic, pdf'
                )
            );
        }

        const mime = canonicalMime(file.mimetype);
        if (GENERIC_MIMES.includes(mime)) {
            return cb(null, true);
        }

        const valid = EXTENSIONS_BY_MIME[mime];
        if (!valid || !valid.includes(ext)) {
            return cb(
                new ApiError(
                    400,
                    'FILE_TYPE_MISMATCH',
                    'نوع الملف لا يطابق امتداده. ارفع الصورة أو الملف بنوعه الصحيح'
                )
            );
        }

        cb(null, true);
    },

});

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

    }
}

function collectUploads(req) {
    const files = [];
    if (req.file) files.push(req.file);
    if (Array.isArray(req.files)) {
        files.push(...req.files);
    } else if (req.files && typeof req.files === 'object') {
        for (const list of Object.values(req.files)) {
            if (Array.isArray(list)) files.push(...list);
        }
    }
    return files.filter((file) => file && file.filename);
}

function cleanupUploadsOnError(req, res, next) {
    res.on('finish', () => {
        if (res.statusCode < 400) return;
        const files = collectUploads(req);
        for (const file of files) {
            removeUpload(fileUrl(file));
        }
    });
    next();
}

module.exports = {
    upload,
    fileUrl,
    fileRecord,
    removeUpload,
    collectUploads,
    cleanupUploadsOnError,
    ALLOWED_TYPES,
    ALLOWED_EXTENSIONS,
    EXTENSIONS_BY_MIME,
    canonicalMime,
};

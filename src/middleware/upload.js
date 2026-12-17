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

function extensionFor(file) {
    const allowed = EXTENSIONS_BY_MIME[file.mimetype] || [];
    const given = path.extname(file.originalname || '').toLowerCase();
    if (allowed.includes(given)) return given;
    return ALLOWED_TYPES[file.mimetype] || given;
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
        const allowed = EXTENSIONS_BY_MIME[file.mimetype];
        if (!allowed) {
            return cb(
                new ApiError(
                    400,
                    'UNSUPPORTED_FILE',
                    'نوع الملف غير مدعوم. المسموح: صور JPG/PNG/WEBP/HEIC أو PDF'
                )
            );
        }

        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!allowed.includes(ext)) {
            return cb(
                new ApiError(
                    400,
                    'FILE_TYPE_MISMATCH',
                    'امتداد الملف لا يطابق نوعه الحقيقي. ارفع الملف بنوعه الصحيح'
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
    EXTENSIONS_BY_MIME,
};

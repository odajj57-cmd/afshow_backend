'use strict';

// يمسك أي خطأ من async handler ويبعته لـ error middleware
module.exports = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

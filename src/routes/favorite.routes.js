'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { authenticate, requireRole } = require('../middleware/auth');
const controller = require('../controllers/favorite.controller');

const router = express.Router();

router.use(authenticate, requireRole('customer'));

router.get('/', asyncHandler(controller.listFavorites));
router.post('/:providerId', asyncHandler(controller.addFavorite));
router.delete('/:providerId', asyncHandler(controller.removeFavorite));

module.exports = router;

'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const controller = require('../controllers/favorite.controller');
const { z, numberLike } = require('../validators/common');

const serviceIdParam = z.object({
  serviceId: z.preprocess(numberLike, z.number().int().positive('معرّف الخدمة غير صحيح')),
});

const router = express.Router();

router.use(authenticate);

router.get('/', asyncHandler(controller.listFavorites));
router.get('/ids', asyncHandler(controller.listFavoriteIds));
router.get('/:serviceId', validate(serviceIdParam, 'params'), asyncHandler(controller.checkFavorite));
router.post('/:serviceId', validate(serviceIdParam, 'params'), asyncHandler(controller.addFavorite));
router.delete(
  '/:serviceId',
  validate(serviceIdParam, 'params'),
  asyncHandler(controller.removeFavorite)
);

module.exports = router;

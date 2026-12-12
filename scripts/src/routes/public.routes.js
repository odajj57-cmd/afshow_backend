'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { optionalAuth } = require('../middleware/auth');
const controller = require('../controllers/public.controller');
const {
  listProvidersQuerySchema,
  listServicesQuerySchema,
  searchQuerySchema,
  availabilityQuerySchema,
  providerIdParam,
} = require('../validators/public.validator');
const { pagination } = require('../validators/common');

const router = express.Router();

router.get('/categories', asyncHandler(controller.listCategories));

router.get(
  '/categories/:id/subcategories',
  validate(providerIdParam, 'params'),
  asyncHandler(controller.listSubcategories)
);

router.get(
  '/search',
  validate(searchQuerySchema, 'query'),
  asyncHandler(controller.searchServices)
);

router.get(
  '/subcategories/:id/services',
  validate(providerIdParam, 'params'),
  validate(listServicesQuerySchema, 'query'),
  asyncHandler(controller.listServices)
);

router.get(
  '/providers',
  validate(listProvidersQuerySchema, 'query'),
  asyncHandler(controller.listProviders)
);

router.get(
  '/providers/:id',
  validate(providerIdParam, 'params'),
  optionalAuth,
  asyncHandler(controller.providerDetail)
);

router.get(
  '/providers/:id/reviews',
  validate(providerIdParam, 'params'),
  validate(pagination, 'query'),
  asyncHandler(controller.providerReviews)
);

router.get(
  '/providers/:id/availability',
  validate(providerIdParam, 'params'),
  validate(availabilityQuerySchema, 'query'),
  asyncHandler(controller.availability)
);

module.exports = router;

'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const controller = require('../controllers/booking.controller');
const {
  createBookingSchema,
  listBookingsQuerySchema,
  reviewSchema,
} = require('../validators/booking.validator');
const { idParam } = require('../validators/common');

const router = express.Router();

router.use(authenticate);

router.post(
  '/',
  requireRole('customer'),
  validate(createBookingSchema),
  asyncHandler(controller.createBooking)
);
router.get(
  '/',
  requireRole('customer'),
  validate(listBookingsQuerySchema, 'query'),
  asyncHandler(controller.listMyBookings)
);
router.get('/:id', validate(idParam, 'params'), asyncHandler(controller.getBooking));
router.post(
  '/:id/cancel',
  requireRole('customer'),
  validate(idParam, 'params'),
  asyncHandler(controller.cancelBooking)
);
router.post(
  '/:id/review',
  requireRole('customer'),
  validate(idParam, 'params'),
  validate(reviewSchema),
  asyncHandler(controller.reviewBooking)
);

module.exports = router;

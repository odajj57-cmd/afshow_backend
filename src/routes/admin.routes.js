'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const controller = require('../controllers/admin.controller');
const {
  applicationsQuerySchema,
  bookingsQuerySchema,
  rejectProviderSchema,
  userStatusSchema,
} = require('../validators/admin.validator');
const { idParam } = require('../validators/common');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.use('/support', require('./admin.support.routes'));

router.get(
  '/providers',
  validate(applicationsQuerySchema, 'query'),
  asyncHandler(controller.listApplications)
);
router.get(
  '/providers/:id',
  validate(idParam, 'params'),
  asyncHandler(controller.applicationDetail)
);
router.post(
  '/providers/:id/approve',
  validate(idParam, 'params'),
  asyncHandler(controller.approveProvider)
);
router.post(
  '/providers/:id/reject',
  validate(idParam, 'params'),
  validate(rejectProviderSchema),
  asyncHandler(controller.rejectProvider)
);

router.get('/bookings', validate(bookingsQuerySchema, 'query'), asyncHandler(controller.listBookings));
router.get('/stats', asyncHandler(controller.stats));
router.get('/users', asyncHandler(controller.listUsers));
router.delete(
  '/users/:id',
  validate(idParam, 'params'),
  asyncHandler(controller.deleteUser)
);
router.patch(
  '/users/:id/status',
  validate(idParam, 'params'),
  validate(userStatusSchema),
  asyncHandler(controller.setUserStatus)
);

module.exports = router;

'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const controller = require('../controllers/admin.controller');
const dashboard = require('../controllers/admin.dashboard.controller');
const {
  applicationsQuerySchema,
  bookingsQuerySchema,
  rejectProviderSchema,
  userStatusSchema,
} = require('../validators/admin.validator');
const {
  categorySchema,
  customersQuerySchema,
  servicesQuerySchema,
  revenueQuerySchema,
  settingsSchema,
  payoutSchema,
  transferSchema,
} = require('../validators/admin.dashboard.validator');
const { idParam } = require('../validators/common');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.use('/support', require('./admin.support.routes'));

router.get('/overview', asyncHandler(dashboard.overview));
router.get('/customers', validate(customersQuerySchema, 'query'), asyncHandler(dashboard.customers));
router.get('/services', validate(servicesQuerySchema, 'query'), asyncHandler(dashboard.services));
router.patch(
  '/services/:id/toggle',
  validate(idParam, 'params'),
  asyncHandler(dashboard.toggleService)
);
router.get('/categories', asyncHandler(dashboard.categories));
router.post('/categories', validate(categorySchema), asyncHandler(dashboard.createCategory));
router.patch(
  '/categories/:id/toggle',
  validate(idParam, 'params'),
  asyncHandler(dashboard.toggleCategory)
);
router.get('/payments', asyncHandler(dashboard.payments));
router.post(
  '/payments/transfers/:id/approve',
  validate(idParam, 'params'),
  asyncHandler(dashboard.approveTransfer)
);
router.get('/revenue', validate(revenueQuerySchema, 'query'), asyncHandler(dashboard.revenue));
router.get('/settings', asyncHandler(dashboard.getSettings));
router.put('/settings', validate(settingsSchema), asyncHandler(dashboard.updateSettings));
router.get('/payout', asyncHandler(dashboard.getPayout));
router.put('/payout', validate(payoutSchema), asyncHandler(dashboard.updatePayout));
router.post('/payout/transfers', validate(transferSchema), asyncHandler(dashboard.requestTransfer));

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
router.post(
  '/users/:id/unlock',
  validate(idParam, 'params'),
  asyncHandler(controller.unlockUser)
);

module.exports = router;

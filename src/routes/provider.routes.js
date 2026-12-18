'use strict';

const express = require('express');

const config = require('../config');
const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { authenticate, requireRole } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');
const { upload } = require('../middleware/upload');
const controller = require('../controllers/provider.controller');
const {
  applySchema,
  updateProfileSchema,
  serviceSchema,
  updateServiceSchema,
  hoursSchema,
  requestsQuerySchema,
  rejectSchema,
  documentsSchema,
} = require('../validators/provider.validator');
const { idParam } = require('../validators/common');

const router = express.Router();
const applyIpLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 30, scope: 'provider-apply-ip' });
const applyPhoneLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 30,
  phoneMax: 10,
  scope: 'provider-apply-phone',
});

router.post(
  '/apply',
  applyIpLimiter,
  upload.fields([
    { name: 'documents', maxCount: config.uploadMaxFiles },
    { name: 'avatar', maxCount: 1 },
  ]),
  applyPhoneLimiter,
  validate(applySchema),
  asyncHandler(controller.apply)
);

router.use(authenticate, requireRole('provider'));

router.get('/status', asyncHandler(controller.myStatus));
router.get('/me', asyncHandler(controller.myProfile));
router.patch('/me', validate(updateProfileSchema), asyncHandler(controller.updateProfile));

router.get('/services', asyncHandler(controller.listServices));

router.post(
  '/services',
  upload.single('image'),
  validate(serviceSchema),
  asyncHandler(controller.createService)
);
router.patch(
  '/services/:id',
  validate(idParam, 'params'),
  upload.single('image'),
  validate(updateServiceSchema),
  asyncHandler(controller.updateService)
);
router.delete('/services/:id', validate(idParam, 'params'), asyncHandler(controller.deleteService));

router.get('/hours', asyncHandler(controller.listHours));
router.put('/hours', validate(hoursSchema), asyncHandler(controller.replaceHours));

router.get(
  '/requests',
  validate(requestsQuerySchema, 'query'),
  asyncHandler(controller.listRequests)
);
router.post(
  '/requests/:id/accept',
  validate(idParam, 'params'),
  asyncHandler(controller.acceptRequest)
);
router.post(
  '/requests/:id/reject',
  validate(idParam, 'params'),
  validate(rejectSchema),
  asyncHandler(controller.rejectRequest)
);
router.post(
  '/requests/:id/complete',
  validate(idParam, 'params'),
  asyncHandler(controller.completeRequest)
);

router.get('/dashboard', asyncHandler(controller.dashboard));

router.post(
  '/documents',
  upload.array('documents', config.uploadMaxFiles),
  validate(documentsSchema),
  asyncHandler(controller.addDocuments)
);
router.delete('/documents/:id', validate(idParam, 'params'), asyncHandler(controller.deleteDocument));

module.exports = router;

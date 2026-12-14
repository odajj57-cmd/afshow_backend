'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');
const controller = require('../controllers/auth.controller');
const {
  registerSchema,
  loginSchema,
  updateMeSchema,
  changePasswordSchema,
  googleSchema,
} = require('../validators/auth.validator');

const router = express.Router();
const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20 });

router.post('/register', validate(registerSchema), asyncHandler(controller.register));
router.post('/login', loginLimiter, validate(loginSchema), asyncHandler(controller.login));
router.post('/google', loginLimiter, validate(googleSchema), asyncHandler(controller.googleLogin));
router.get('/me', authenticate, asyncHandler(controller.me));
router.patch('/me', authenticate, validate(updateMeSchema), asyncHandler(controller.updateMe));
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(controller.changePassword)
);

module.exports = router;

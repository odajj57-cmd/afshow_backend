'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');
const controller = require('../controllers/auth.controller');
const otp = require('../controllers/otp.controller');
const {
  registerSchema,
  loginSchema,
  updateMeSchema,
  changePasswordSchema,
  googleSchema,
  otpRequestSchema,
  otpVerifySchema,
} = require('../validators/auth.validator');

const router = express.Router();
const loginLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, scope: 'login' });
const googleLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, scope: 'google' });
const otpRequestLimiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 10, scope: 'otp-request' });
const otpVerifyLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, scope: 'otp-verify' });

router.post('/register', validate(registerSchema), asyncHandler(controller.register));
router.post('/login', validate(loginSchema), loginLimiter, asyncHandler(controller.login));
router.post('/google', validate(googleSchema), googleLimiter, asyncHandler(controller.googleLogin));
router.post(
  '/otp/request',
  otpRequestLimiter,
  validate(otpRequestSchema),
  asyncHandler(otp.requestCode)
);
router.post(
  '/otp/verify',
  otpVerifyLimiter,
  validate(otpVerifySchema),
  asyncHandler(otp.verifyCode)
);
router.get('/me', authenticate, asyncHandler(controller.me));
router.patch('/me', authenticate, validate(updateMeSchema), asyncHandler(controller.updateMe));
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(controller.changePassword)
);

module.exports = router;

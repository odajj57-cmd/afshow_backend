'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const controller = require('../controllers/support.controller');
const { sendMessageSchema, messagesQuerySchema } = require('../validators/support.validator');

const router = express.Router();

router.use(authenticate);

router.get('/conversation', asyncHandler(controller.open));
router.get('/messages', validate(messagesQuerySchema, 'query'), asyncHandler(controller.listMessages));
router.post('/messages', validate(sendMessageSchema), asyncHandler(controller.send));
router.post('/read', asyncHandler(controller.markRead));

module.exports = router;

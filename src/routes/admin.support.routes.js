'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const controller = require('../controllers/admin.support.controller');
const { sendMessageSchema, messagesQuerySchema } = require('../validators/support.validator');
const { idParam } = require('../validators/common');

const router = express.Router();

router.get(
  '/conversations',
  validate(messagesQuerySchema, 'query'),
  asyncHandler(controller.listConversations)
);
router.get(
  '/conversations/:id',
  validate(idParam, 'params'),
  asyncHandler(controller.conversationDetail)
);
router.get(
  '/conversations/:id/messages',
  validate(idParam, 'params'),
  validate(messagesQuerySchema, 'query'),
  asyncHandler(controller.listMessages)
);
router.post(
  '/conversations/:id/messages',
  validate(idParam, 'params'),
  validate(sendMessageSchema),
  asyncHandler(controller.reply)
);
router.post(
  '/conversations/:id/read',
  validate(idParam, 'params'),
  asyncHandler(controller.markRead)
);

module.exports = router;

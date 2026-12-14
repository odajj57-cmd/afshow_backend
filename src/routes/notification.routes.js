'use strict';

const express = require('express');

const asyncHandler = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const controller = require('../controllers/notification.controller');
const { listNotificationsQuerySchema } = require('../validators/notification.validator');
const { idParam } = require('../validators/common');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listNotificationsQuerySchema, 'query'), asyncHandler(controller.list));
router.get('/unread-count', asyncHandler(controller.unreadCount));
router.post('/read-all', asyncHandler(controller.readAll));
router.post('/:id/read', validate(idParam, 'params'), asyncHandler(controller.markRead));

module.exports = router;

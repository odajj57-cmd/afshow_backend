'use strict';

const express = require('express');

const router = express.Router();

router.use('/auth', require('./auth.routes'));
router.use('/provider', require('./provider.routes'));
router.use('/public', require('./public.routes'));
router.use('/bookings', require('./booking.routes'));
router.use('/favorites', require('./favorite.routes'));
router.use('/notifications', require('./notification.routes'));
router.use('/support', require('./support.routes'));
router.use('/admin', require('./admin.routes'));

module.exports = router;

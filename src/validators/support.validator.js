'use strict';

const { z, pagination } = require('./common');

const sendMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'الرسالة فاضية')
    .max(2000, 'الرسالة طويلة جداً (2000 حرف كحد أقصى)'),
});

const messagesQuerySchema = pagination;

module.exports = { sendMessageSchema, messagesQuerySchema };

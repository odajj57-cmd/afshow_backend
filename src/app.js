'use strict';

const path = require('path');

const cors = require('cors');
const express = require('express');

const config = require('./config');
const routes = require('./routes');
const { requestLogger } = require('./middleware/requestLogger');
const { notFoundHandler, errorHandler } = require('./middleware/error');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

app.use(
  '/uploads',
  express.static(config.uploadDir, {
    maxAge: '7d',
    index: false,
    dotfiles: 'deny',
  })
);

app.use(
  '/admin',
  express.static(path.join(__dirname, '..', 'public', 'admin'), {
    index: 'index.html',
    maxAge: 0,
  })
);

app.use(
  '/admin_support',
  express.static(path.join(__dirname, '..', 'public', 'admin_support'), {
    index: 'index.html',
    maxAge: 0,
  })
);

app.get('/', (req, res) => {
  res.json({
    data: {
      name: 'AFshow API',
      version: '1.0.0',
      docs: 'اقرأ README.md لمعرفة كل المسارات',
    },
  });
});

app.get('/api/health', (req, res) => {
  res.json({ data: { status: 'ok', time: new Date().toISOString() } });
});

app.use('/api', routes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

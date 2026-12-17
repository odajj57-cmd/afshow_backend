'use strict';

const path = require('path');

const cors = require('cors');
const express = require('express');
const helmet = require('helmet');

const config = require('./config');
const routes = require('./routes');
const { buildCorsOptions } = require('./middleware/cors');
const { requestLogger } = require('./middleware/requestLogger');
const { cleanupUploadsOnError } = require('./middleware/upload');
const { notFoundHandler, errorHandler } = require('./middleware/error');

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'font-src': ["'self'", 'data:', 'https:'],
        'connect-src': ["'self'"],
        'frame-ancestors': ["'self'"],
        'upgrade-insecure-requests': null,
      },
    },
  })
);

app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);
app.use(cleanupUploadsOnError);

app.use(
  '/uploads',
  express.static(config.uploadDir, {
    maxAge: '7d',
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    },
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

app.get('/.well-known/security.txt', (req, res) => {
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const body = [
    `Contact: ${config.securityContact}`,
    `Expires: ${expires}`,
    'Preferred-Languages: ar, en',
    'Canonical: /.well-known/security.txt',
    '',
  ].join('\n');
  res.type('text/plain; charset=utf-8').send(body);
});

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

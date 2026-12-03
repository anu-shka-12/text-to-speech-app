import express from 'express';
import cors from 'cors';
import { createTtsRouter } from './routes/ttsRoutes.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { securityHeaders } from './middleware/requestValidation.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

/**
 * Build allowed CORS origins from CLIENT_ORIGIN environment variable.
 */
function getAllowedOrigins() {
  const configured = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return new Set(configured);
}

/**
 * Configure and return the Express application.
 */
export function createApp(deps = {}) {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  app.disable('x-powered-by');
  app.use(securityHeaders);

  app.use(
    cors({
      origin(origin, callback) {
        // Allow requests with no Origin header (e.g., Postman, curl, server-to-server)
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error('CORS: Origin is not allowed by server policy.'));
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type'],
      exposedHeaders: ['X-Audio-Format', 'Content-Disposition'],
    })
  );

  app.use(express.json({ limit: '32kb' }));
  app.use('/api', apiRateLimiter);
  app.use('/api', createTtsRouter(deps));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

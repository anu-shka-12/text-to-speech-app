import rateLimit from 'express-rate-limit';

/**
 * General API rate limiter across all /api routes.
 */
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests. Please try again after a few minutes.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});

/**
 * Stricter rate limiter for speech generation to protect the TTS provider API.
 */
export const ttsRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many speech generation requests. Please wait a minute and try again.',
    code: 'TTS_RATE_LIMIT_EXCEEDED',
  },
});

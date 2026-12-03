import { AppError } from '../utils/AppError.js';

/**
 * Enforce application/json Content-Type on JSON POST endpoints.
 */
export function requireJsonContentType(req, _res, next) {
  if (!req.is('application/json')) {
    return next(
      new AppError('Content-Type header must be application/json.', 400, 'INVALID_CONTENT_TYPE')
    );
  }
  return next();
}

/**
 * Apply basic security headers without extra dependencies.
 */
export function securityHeaders(_req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

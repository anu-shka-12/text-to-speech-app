/**
 * Handle unknown routes with HTTP 404.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found.`,
    code: 'NOT_FOUND',
  });
}

/**
 * Centralized Express error handler mapping operational and JSON errors cleanly.
 */
export function errorHandler(err, _req, res, _next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON in request body.',
      code: 'INVALID_JSON',
    });
  }

  if (err.type === 'entity.too.large') {
    return res.status(400).json({
      error: 'Request payload is too large.',
      code: 'PAYLOAD_TOO_LARGE',
    });
  }

  if (err.message && err.message.startsWith('CORS:')) {
    return res.status(403).json({
      error: err.message,
      code: 'CORS_FORBIDDEN',
    });
  }

  const statusCode = err.statusCode || 500;
  const message = err.isOperational
    ? err.message
    : 'An unexpected internal server error occurred.';
  const code = err.code || 'INTERNAL_ERROR';

  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error(`[Server Error ${statusCode}]`, err.message);
  }

  return res.status(statusCode).json({
    error: message,
    code,
  });
}

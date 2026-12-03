import { Router } from 'express';
import { createTtsController } from '../controllers/ttsController.js';
import { ttsRateLimiter } from '../middleware/rateLimiter.js';
import { requireJsonContentType } from '../middleware/requestValidation.js';

/**
 * Create /api router with optional controller dependency injection for testing.
 */
export function createTtsRouter(deps = {}) {
  const router = Router();
  const controller = createTtsController(deps);

  router.get('/health', controller.getHealth);
  router.get('/voices', controller.listVoices);
  router.post('/tts', ttsRateLimiter, requireJsonContentType, controller.textToSpeech);

  return router;
}

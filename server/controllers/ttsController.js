import { validateTtsInput } from '../utils/validators.js';
import { fetchVoices, getTtsConfig, synthesizeSpeech } from '../services/ttsService.js';

/**
 * Create TTS controllers with injectable service functions for testability.
 */
export function createTtsController(deps = {}) {
  const getVoices = deps.fetchVoices || fetchVoices;
  const generateSpeech = deps.synthesizeSpeech || synthesizeSpeech;
  const resolveConfig = deps.getTtsConfig || getTtsConfig;

  function getHealth(_req, res) {
    const externalConfigured = Boolean(resolveConfig(process.env));

    return res.status(200).json({
      status: 'ok',
      message: 'Text-to-Speech API is running.',
      mode: externalConfigured ? 'provider' : 'browser',
      ttsConfigured: externalConfigured,
      timestamp: new Date().toISOString(),
    });
  }

  async function listVoices(_req, res, next) {
    try {
      const externalConfigured = Boolean(resolveConfig(process.env));
      const voices = await getVoices();
      return res.status(200).json({
        mode: externalConfigured && voices.length > 0 ? 'provider' : 'browser',
        voices,
      });
    } catch (error) {
      return next(error);
    }
  }

  async function textToSpeech(req, res, next) {
    try {
      const validated = validateTtsInput(req.body || {});
      const result = await generateSpeech(validated);

      // When no external TTS provider is configured, return validated metadata for Browser Web Speech API playback.
      if (!result) {
        return res.status(200).json({
          mode: 'browser',
          validated: true,
          ...validated,
          message: 'Request validated for Browser Web Speech API playback.',
        });
      }

      const { audioBuffer, contentType, format } = result;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', audioBuffer.length);
      res.setHeader('Content-Disposition', `inline; filename="speech.${format}"`);
      res.setHeader('X-Audio-Format', format);
      res.setHeader('Cache-Control', 'no-store');

      return res.status(200).send(audioBuffer);
    } catch (error) {
      return next(error);
    }
  }

  return {
    getHealth,
    listVoices,
    textToSpeech,
  };
}

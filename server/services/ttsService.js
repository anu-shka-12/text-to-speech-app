import { AppError } from '../utils/AppError.js';
import {
  SUPPORTED_LANGUAGES,
  extractAccent,
  getLanguageFamily,
  isSupportedLocale,
} from '../utils/languages.js';
import { buildSsml } from '../utils/ssml.js';

const VOICES_CACHE_TTL_MS = 15 * 60 * 1000;
const VOICES_TIMEOUT_MS = 15_000;
const SYNTHESIS_TIMEOUT_MS = 30_000;
const OUTPUT_FORMAT = 'audio-16khz-128kbitrate-mono-mp3';

const PLACEHOLDER_KEYS = new Set(['', 'your_api_key']);
const PLACEHOLDER_REGIONS = new Set(['', 'your_region']);

let cachedVoices = null;
let cacheKey = '';
let cacheExpiresAt = 0;

/**
 * Check whether optional external TTS provider credentials are configured.
 */
export function isExternalTtsConfigured(env = process.env) {
  const apiKey = (env.TTS_API_KEY || '').trim();
  const region = (env.TTS_REGION || '').trim();
  const rawEndpoint = (env.TTS_ENDPOINT || '').trim().replace(/\/+$/, '');

  const hasValidKey = !PLACEHOLDER_KEYS.has(apiKey);
  const hasValidEndpoint =
    Boolean(rawEndpoint) && !rawEndpoint.includes('your_region') && /^https?:\/\//i.test(rawEndpoint);
  const hasValidRegion = !PLACEHOLDER_REGIONS.has(region);

  return hasValidKey && (hasValidEndpoint || hasValidRegion);
}

/**
 * Resolve optional external TTS endpoint and credentials from environment variables.
 */
export function getTtsConfig(env = process.env) {
  if (!isExternalTtsConfigured(env)) {
    return null;
  }

  const apiKey = (env.TTS_API_KEY || '').trim();
  const region = (env.TTS_REGION || '').trim();
  const rawEndpoint = (env.TTS_ENDPOINT || '').trim().replace(/\/+$/, '');
  const hasValidEndpoint =
    Boolean(rawEndpoint) && !rawEndpoint.includes('your_region') && /^https?:\/\//i.test(rawEndpoint);

  const endpoint = hasValidEndpoint
    ? rawEndpoint
    : `https://${encodeURIComponent(region)}.tts.speech.microsoft.com`;

  return { apiKey, region, endpoint };
}

/**
 * Clear the in-memory voices cache (useful for testing).
 */
export function clearVoicesCache() {
  cachedVoices = null;
  cacheKey = '';
  cacheExpiresAt = 0;
}

/**
 * Map upstream provider HTTP error statuses to application HTTP status codes.
 */
function mapProviderErrorStatus(status, fallbackMessage) {
  if (status === 401) {
    return new AppError('Invalid TTS API credentials.', 401, 'INVALID_CREDENTIALS');
  }
  if (status === 403) {
    return new AppError('Access to the TTS provider was forbidden.', 403, 'PROVIDER_FORBIDDEN');
  }
  if (status === 429) {
    return new AppError('TTS provider rate limit exceeded. Please try again shortly.', 429, 'PROVIDER_RATE_LIMIT');
  }
  if (status === 400) {
    return new AppError(fallbackMessage || 'TTS provider rejected the request parameters.', 400, 'PROVIDER_BAD_REQUEST');
  }
  return new AppError(
    fallbackMessage || 'The external TTS provider is currently unavailable.',
    503,
    'PROVIDER_UNAVAILABLE'
  );
}

/**
 * Fetch with an explicit AbortController timeout.
 */
async function fetchWithTimeout(fetchFn, url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchFn(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new AppError('TTS provider request timed out. Please try again.', 503, 'PROVIDER_TIMEOUT');
    }
    throw new AppError(
      'Unable to connect to the TTS provider. Please try again later.',
      503,
      'PROVIDER_CONNECTION_ERROR'
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Normalize and filter raw provider voices to supported assignment languages.
 */
export function normalizeProviderVoices(rawVoices) {
  if (!Array.isArray(rawVoices)) {
    return [];
  }

  return rawVoices
    .filter((voice) => voice && voice.ShortName && voice.Locale && isSupportedLocale(voice.Locale))
    .map((voice) => {
      const languageFamily = getLanguageFamily(voice.Locale);
      return {
        name: voice.ShortName,
        displayName: voice.DisplayName || voice.LocalName || voice.ShortName,
        language: voice.Locale,
        languageFamily,
        languageName: SUPPORTED_LANGUAGES[languageFamily],
        gender: voice.Gender || 'Neutral',
        accent: extractAccent(voice.LocaleName, voice.Locale),
      };
    })
    .sort((a, b) => {
      const langCmp = a.languageName.localeCompare(b.languageName);
      if (langCmp !== 0) return langCmp;
      const accentCmp = a.accent.localeCompare(b.accent);
      if (accentCmp !== 0) return accentCmp;
      return a.displayName.localeCompare(b.displayName);
    });
}

/**
 * Fetch available voices when optional external TTS credentials are configured.
 * Returns an empty array when running in Browser Web Speech API mode.
 */
export async function fetchVoices({ env = process.env, fetchFn = fetch } = {}) {
  const config = getTtsConfig(env);
  if (!config) {
    return [];
  }

  const { apiKey, endpoint } = config;
  const currentKey = `${endpoint}:${apiKey}`;

  if (cachedVoices && cacheKey === currentKey && Date.now() < cacheExpiresAt) {
    return cachedVoices;
  }

  const response = await fetchWithTimeout(
    fetchFn,
    `${endpoint}/cognitiveservices/voices/list`,
    {
      method: 'GET',
      headers: {
        'Ocp-Apim-Subscription-Key': apiKey,
      },
    },
    VOICES_TIMEOUT_MS
  );

  if (!response.ok) {
    throw mapProviderErrorStatus(response.status, 'Failed to retrieve voices from TTS provider.');
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new AppError('Received invalid response from TTS provider.', 503, 'INVALID_PROVIDER_RESPONSE');
  }

  const voices = normalizeProviderVoices(data);
  cachedVoices = voices;
  cacheKey = currentKey;
  cacheExpiresAt = Date.now() + VOICES_CACHE_TTL_MS;

  return voices;
}

/**
 * Generate speech audio when optional external TTS credentials are configured.
 */
export async function synthesizeSpeech(
  { text, language, voice },
  { env = process.env, fetchFn = fetch } = {}
) {
  const config = getTtsConfig(env);
  if (!config) {
    return null;
  }

  const { apiKey, endpoint } = config;
  const voices = await fetchVoices({ env, fetchFn });

  const normalizedLang = language.toLowerCase();
  const isLocaleCode = normalizedLang.includes('-');

  const voicesForLanguage = voices.filter((v) =>
    isLocaleCode
      ? v.language.toLowerCase() === normalizedLang
      : v.languageFamily.toLowerCase() === normalizedLang
  );

  if (voicesForLanguage.length === 0) {
    throw new AppError(
      `Language "${language}" is not supported by the active TTS provider.`,
      400,
      'UNSUPPORTED_LANGUAGE'
    );
  }

  const matchedVoiceByName = voices.find((v) => v.name === voice);
  if (!matchedVoiceByName) {
    throw new AppError(
      `Voice "${voice}" is not available from the active TTS provider.`,
      400,
      'INVALID_VOICE'
    );
  }

  const belongsToLanguage = isLocaleCode
    ? matchedVoiceByName.language.toLowerCase() === normalizedLang
    : matchedVoiceByName.languageFamily.toLowerCase() === normalizedLang;

  if (!belongsToLanguage) {
    throw new AppError(
      `Voice "${voice}" does not belong to language "${language}".`,
      400,
      'VOICE_LANGUAGE_MISMATCH'
    );
  }

  const ssml = buildSsml({
    text,
    language: matchedVoiceByName.language,
    voice: matchedVoiceByName.name,
  });

  const response = await fetchWithTimeout(
    fetchFn,
    `${endpoint}/cognitiveservices/v1`,
    {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': apiKey,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': OUTPUT_FORMAT,
        'User-Agent': 'text-to-speech-app',
      },
      body: ssml,
    },
    SYNTHESIS_TIMEOUT_MS
  );

  if (!response.ok) {
    throw mapProviderErrorStatus(response.status, 'TTS provider failed to synthesize speech.');
  }

  const arrayBuffer = await response.arrayBuffer();
  const audioBuffer = Buffer.from(arrayBuffer);

  if (audioBuffer.length === 0) {
    throw new AppError('TTS provider returned an empty audio stream.', 503, 'EMPTY_AUDIO_RESPONSE');
  }

  return {
    audioBuffer,
    contentType: 'audio/mpeg',
    format: 'mp3',
    voice: matchedVoiceByName,
  };
}

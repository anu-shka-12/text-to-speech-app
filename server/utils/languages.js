/**
 * Assignment-supported base languages mapped to human-readable labels.
 * Voices from the active TTS provider are filtered to these languages.
 */
export const SUPPORTED_LANGUAGES = {
  en: 'English',
  hi: 'Hindi',
  gu: 'Gujarati',
  mr: 'Marathi',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
};

export const MAX_TEXT_LENGTH = 5000;

/**
 * Extract base language code (e.g., "en-US" -> "en").
 */
export function getLanguageFamily(locale = '') {
  return String(locale).split('-')[0].toLowerCase();
}

/**
 * Extract accent/region label from Azure LocaleName (e.g., "English (United States)" -> "United States").
 */
export function extractAccent(localeName = '', locale = '') {
  const match = String(localeName).match(/\(([^)]+)\)/);
  if (match && match[1]) {
    return match[1].trim();
  }
  const parts = String(locale).split('-');
  return parts[1] ? parts[1].toUpperCase() : '';
}

/**
 * Check whether a locale belongs to one of the assignment-supported languages.
 */
export function isSupportedLocale(locale) {
  const family = getLanguageFamily(locale);
  return Object.prototype.hasOwnProperty.call(SUPPORTED_LANGUAGES, family);
}

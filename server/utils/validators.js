import { AppError } from './AppError.js';
import { MAX_TEXT_LENGTH, isSupportedLocale } from './languages.js';

// Disallow ASCII control characters except tab (\x09), LF (\x0A), and CR (\x0D).
const UNSUPPORTED_CONTROL_CHARS_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;

/**
 * Validate incoming TTS request payload fields.
 * Throws AppError (400) on invalid input.
 */
export function validateTtsInput({ text, language, voice }) {
  if (typeof text !== 'string') {
    throw new AppError('Text must be provided as a string.', 400, 'INVALID_TEXT');
  }

  const trimmedText = text.trim();
  if (!trimmedText) {
    throw new AppError('Text cannot be empty.', 400, 'EMPTY_TEXT');
  }

  if (text.length > MAX_TEXT_LENGTH) {
    throw new AppError(
      `Text exceeds the maximum limit of ${MAX_TEXT_LENGTH} characters.`,
      400,
      'TEXT_TOO_LONG'
    );
  }

  if (UNSUPPORTED_CONTROL_CHARS_REGEX.test(text)) {
    throw new AppError(
      'Text contains unsupported control characters.',
      400,
      'UNSUPPORTED_CHARACTERS'
    );
  }

  if (typeof language !== 'string' || !language.trim()) {
    throw new AppError('Language is required.', 400, 'INVALID_LANGUAGE');
  }

  const normalizedLanguage = language.trim();
  if (!isSupportedLocale(normalizedLanguage)) {
    throw new AppError(
      `Language "${normalizedLanguage}" is not supported.`,
      400,
      'UNSUPPORTED_LANGUAGE'
    );
  }

  if (typeof voice !== 'string' || !voice.trim()) {
    throw new AppError('Voice is required.', 400, 'INVALID_VOICE');
  }

  return {
    text: trimmedText,
    language: normalizedLanguage,
    voice: voice.trim(),
  };
}

export const MAX_TEXT_LENGTH = 5000;

export const SUPPORTED_LANGUAGES = {
  en: 'English',
  hi: 'Hindi',
  gu: 'Gujarati',
  mr: 'Marathi',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
};

const UNSUPPORTED_CONTROL_CHARS_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;

/**
 * Count characters and words in the input text.
 */
export function getTextStats(text) {
  const charCount = text.length;
  const trimmed = text.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  return { charCount, wordCount };
}

/**
 * Validate text input on the client before calling the backend.
 */
export function validateText(text) {
  if (!text || !text.trim()) {
    return 'Please enter some text to convert to speech.';
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return `Text exceeds the maximum limit of ${MAX_TEXT_LENGTH} characters.`;
  }
  if (UNSUPPORTED_CONTROL_CHARS_REGEX.test(text)) {
    return 'Text contains unsupported control characters.';
  }
  return '';
}

/**
 * Validate all inputs required to generate speech.
 */
export function validateSpeechRequest({ text, language, voice }) {
  const textError = validateText(text);
  if (textError) return textError;

  if (!language) {
    return 'Please select a language.';
  }
  if (!voice) {
    return 'Please select a voice.';
  }
  return '';
}

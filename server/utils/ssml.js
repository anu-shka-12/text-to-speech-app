/**
 * Escape XML special characters so user text cannot break or inject SSML tags.
 */
export function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Build an Azure Speech SSML document for synthesis.
 */
export function buildSsml({ text, language, voice }) {
  const safeLanguage = escapeXml(language);
  const safeVoice = escapeXml(voice);
  const safeText = escapeXml(text);

  return `<speak version="1.0" xml:lang="${safeLanguage}"><voice xml:lang="${safeLanguage}" name="${safeVoice}">${safeText}</voice></speak>`;
}

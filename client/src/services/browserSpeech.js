import { SUPPORTED_LANGUAGES } from '../utils/validation.js';

const languageDisplayNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'language' })
    : null;

const regionDisplayNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

// Keep a module-level reference so Chromium/Edge does not garbage-collect active utterances.
let activeUtterance = null;
let pendingSpeakTimer = null;

// Track browser voices that already failed synthesis so we do not repeatedly retry them.
const failedVoiceKeys = new Set();

function getVoiceKey(voice) {
  if (!voice) return '';
  const lang = String(voice.lang || '').trim().replace(/_/g, '-').toLowerCase();
  return `${voice.voiceURI || voice.name || ''}::${lang}`;
}

export function clearFailedBrowserVoices() {
  failedVoiceKeys.clear();
}

function formatLanguageName(family) {
  if (SUPPORTED_LANGUAGES[family]) {
    return SUPPORTED_LANGUAGES[family];
  }
  if (languageDisplayNames) {
    try {
      const label = languageDisplayNames.of(family);
      if (label) {
        return label.charAt(0).toUpperCase() + label.slice(1);
      }
    } catch {
      // Fall back to uppercase code below
    }
  }
  return family.toUpperCase();
}

function formatAccentName(regionCode) {
  if (!regionCode) return '';
  const upper = regionCode.toUpperCase();
  if (regionDisplayNames && /^[A-Z]{2}$/.test(upper)) {
    try {
      const label = regionDisplayNames.of(upper);
      if (label) return label;
    } catch {
      // Fall back to region code
    }
  }
  return upper;
}

/**
 * Check if the Browser Web Speech API is supported in this browser.
 */
export function isBrowserSpeechSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window
  );
}

/**
 * Normalize real browser SpeechSynthesisVoice objects to working local voices.
 * Excludes non-local (localService === false, e.g. Microsoft Online Natural) voices
 * and any voice that has already failed synthesis.
 */
export function normalizeBrowserVoices(rawVoices = [], { localOnly = true } = {}) {
  if (!Array.isArray(rawVoices)) {
    return [];
  }

  return rawVoices
    .filter((voice) => {
      if (!voice || !voice.name || !voice.lang) return false;
      if (localOnly && voice.localService !== true) return false;
      if (failedVoiceKeys.has(getVoiceKey(voice))) return false;
      return true;
    })
    .map((voice, index) => {
      const normalizedLang = String(voice.lang).trim().replace(/_/g, '-');
      const [rawFamily = '', regionPart = ''] = normalizedLang.split('-');
      const family = rawFamily.toLowerCase();

      return {
        name: `${voice.voiceURI || voice.name}::${normalizedLang}::${index}`,
        displayName: voice.name,
        language: normalizedLang,
        languageFamily: family,
        languageName: formatLanguageName(family),
        gender: '',
        accent: formatAccentName(regionPart),
        localService: Boolean(voice.localService),
        source: 'browser',
        _voiceURI: voice.voiceURI || '',
        _nativeVoice: voice,
      };
    })
    .filter((voice) => Boolean(voice.languageFamily))
    .sort((a, b) => {
      const langCmp = a.languageName.localeCompare(b.languageName);
      if (langCmp !== 0) return langCmp;
      const accentCmp = a.accent.localeCompare(b.accent);
      if (accentCmp !== 0) return accentCmp;
      return a.displayName.localeCompare(b.displayName);
    });
}

/**
 * Check whether at least one working local browser voice exists for a language family (e.g. "hi").
 */
export function hasWorkingLocalVoice(rawVoices, languageFamily) {
  if (!Array.isArray(rawVoices) || !languageFamily) return false;
  const target = String(languageFamily).toLowerCase();
  return rawVoices.some((voice) => {
    if (!voice || voice.localService !== true || !voice.lang) return false;
    if (failedVoiceKeys.has(getVoiceKey(voice))) return false;
    const family = String(voice.lang).trim().replace(/_/g, '-').split('-')[0].toLowerCase();
    return family === target;
  });
}

/**
 * Retrieve currently loaded working local browser voices.
 */
export function getBrowserVoices() {
  if (!isBrowserSpeechSupported()) {
    return [];
  }
  return normalizeBrowserVoices(window.speechSynthesis.getVoices() || [], { localOnly: true });
}

/**
 * Retrieve raw browser voices count & working local voices immediately and on voiceschanged.
 */
export function subscribeToBrowserVoices(onVoicesLoaded) {
  if (!isBrowserSpeechSupported()) {
    return () => {};
  }

  const emitVoices = () => {
    const rawVoices = window.speechSynthesis.getVoices() || [];
    const localVoices = normalizeBrowserVoices(rawVoices, { localOnly: true });
    if (rawVoices.length > 0 || localVoices.length > 0) {
      onVoicesLoaded?.(localVoices, rawVoices);
    }
  };

  emitVoices();

  const synthesis = window.speechSynthesis;
  if (typeof synthesis.addEventListener === 'function') {
    synthesis.addEventListener('voiceschanged', emitVoices);
    return () => synthesis.removeEventListener('voiceschanged', emitVoices);
  }

  synthesis.onvoiceschanged = emitVoices;
  return () => {
    if (synthesis.onvoiceschanged === emitVoices) {
      synthesis.onvoiceschanged = null;
    }
  };
}

/**
 * Look up a fresh SpeechSynthesisVoice instance from speechSynthesis.getVoices().
 */
function resolveNativeVoice(voiceObj) {
  if (!voiceObj) return null;
  const freshVoices = window.speechSynthesis.getVoices() || [];
  const normalizedTargetLang = String(voiceObj.language || '').toLowerCase();

  const exactMatch = freshVoices.find(
    (v) =>
      v &&
      ((voiceObj._voiceURI && v.voiceURI === voiceObj._voiceURI) ||
        v.name === voiceObj.displayName) &&
      String(v.lang || '').replace(/_/g, '-').toLowerCase() === normalizedTargetLang
  );

  return exactMatch || voiceObj._nativeVoice || null;
}

/**
 * Find an untried local voice (localService === true) for the same language.
 * Never returns voices from a different language or voices that already failed.
 */
function findUntriedLocalVoice(voiceObj) {
  const freshVoices = window.speechSynthesis.getVoices() || [];
  const targetLang = String(voiceObj?.language || '').toLowerCase();
  const targetFamily = String(
    voiceObj?.languageFamily || targetLang.split('-')[0] || ''
  ).toLowerCase();

  const isUntriedLocal = (voice) =>
    Boolean(voice) &&
    voice.localService === true &&
    !failedVoiceKeys.has(getVoiceKey(voice));

  const sameLocale = freshVoices.find(
    (v) =>
      isUntriedLocal(v) &&
      String(v.lang || '').replace(/_/g, '-').toLowerCase() === targetLang
  );
  if (sameLocale) return sameLocale;

  return (
    freshVoices.find(
      (v) =>
        isUntriedLocal(v) &&
        String(v.lang || '').replace(/_/g, '-').toLowerCase().split('-')[0] === targetFamily
    ) || null
  );
}

function buildUnavailableLanguageError(voiceObj) {
  const family =
    voiceObj?.languageFamily ||
    String(voiceObj?.language || '').split('-')[0].toLowerCase();
  const languageLabel =
    voiceObj?.languageName || (family ? formatLanguageName(family) : 'selected');

  return new Error(
    `Browser ${languageLabel} speech is unavailable: no working local ${languageLabel} voice is installed on this device. Configure backend TTS credentials in .env or select another available language.`
  );
}

/**
 * Speak text using a working local Browser Web Speech API voice.
 */
export function speakWithBrowser({
  text,
  voiceObj,
  onStart,
  onPause,
  onResume,
  onEnd,
  onError,
}) {
  if (!isBrowserSpeechSupported()) {
    onError?.(new Error('Browser Web Speech API is not supported in this browser.'));
    return;
  }

  if (pendingSpeakTimer) {
    clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }

  const synthesis = window.speechSynthesis;
  const selectedNativeVoice = resolveNativeVoice(voiceObj);
  const selectedKey = getVoiceKey(selectedNativeVoice);

  if (
    !selectedNativeVoice ||
    selectedNativeVoice.localService !== true ||
    (selectedKey && failedVoiceKeys.has(selectedKey))
  ) {
    const localReplacement = findUntriedLocalVoice(voiceObj);
    if (!localReplacement) {
      onError?.(buildUnavailableLanguageError(voiceObj));
      return;
    }
    startSpeech(localReplacement);
    return;
  }

  startSpeech(selectedNativeVoice);

  function startSpeech(initialVoice) {
    const startUtterance = (nativeVoice) => {
      const utterance = new SpeechSynthesisUtterance(text);
      activeUtterance = utterance;

      if (nativeVoice) {
        utterance.voice = nativeVoice;
        utterance.lang = String(nativeVoice.lang || voiceObj?.language || '').replace(/_/g, '-');
      } else if (voiceObj?.language) {
        utterance.lang = voiceObj.language;
      }

      utterance.onstart = () => onStart?.();
      utterance.onpause = () => onPause?.();
      utterance.onresume = () => onResume?.();
      utterance.onend = () => {
        if (activeUtterance === utterance) {
          activeUtterance = null;
        }
        onEnd?.();
      };
      utterance.onerror = (event) => {
        if (activeUtterance === utterance) {
          activeUtterance = null;
        }
        if (event.error === 'canceled' || event.error === 'interrupted') {
          onEnd?.();
          return;
        }

        if (nativeVoice) {
          failedVoiceKeys.add(getVoiceKey(nativeVoice));
        }

        if (event.error === 'synthesis-failed') {
          const localAlternative = findUntriedLocalVoice(voiceObj);
          if (localAlternative) {
            startUtterance(localAlternative);
            return;
          }
          onError?.(buildUnavailableLanguageError(voiceObj));
          return;
        }

        onError?.(new Error(`Browser speech playback failed: ${event.error || 'unknown error'}.`));
      };

      if (synthesis.paused) {
        synthesis.resume();
      }
      synthesis.speak(utterance);
    };

    if (synthesis.speaking || synthesis.pending) {
      synthesis.cancel();
      pendingSpeakTimer = setTimeout(() => {
        pendingSpeakTimer = null;
        startUtterance(initialVoice);
      }, 60);
    } else {
      startUtterance(initialVoice);
    }
  }
}

export function pauseBrowserSpeech() {
  if (isBrowserSpeechSupported() && window.speechSynthesis.speaking) {
    window.speechSynthesis.pause();
  }
}

export function resumeBrowserSpeech() {
  if (isBrowserSpeechSupported() && window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }
}

export function stopBrowserSpeech() {
  if (pendingSpeakTimer) {
    clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  activeUtterance = null;
  if (isBrowserSpeechSupported()) {
    window.speechSynthesis.cancel();
  }
}

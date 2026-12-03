import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearFailedBrowserVoices,
  getBrowserVoices,
  hasWorkingLocalVoice,
  normalizeBrowserVoices,
  pauseBrowserSpeech,
  resumeBrowserSpeech,
  speakWithBrowser,
  subscribeToBrowserVoices,
} from '../src/services/browserSpeech.js';

function setupMockWindow({
  initialVoices = [],
  speaking = false,
  failingVoiceNames = new Set(),
} = {}) {
  const listeners = new Map();
  let voices = initialVoices;
  let canceled = 0;
  let pausedCount = 0;
  let resumedCount = 0;
  const spokenUtterances = [];

  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.voice = null;
      this.lang = '';
      this.onstart = null;
      this.onpause = null;
      this.onresume = null;
      this.onend = null;
      this.onerror = null;
    }
  }

  globalThis.window = {
    SpeechSynthesisUtterance: MockUtterance,
    speechSynthesis: {
      speaking,
      pending: false,
      paused: false,
      getVoices: () => voices,
      cancel: () => {
        canceled += 1;
        globalThis.window.speechSynthesis.speaking = false;
      },
      pause: () => {
        pausedCount += 1;
        globalThis.window.speechSynthesis.paused = true;
      },
      resume: () => {
        resumedCount += 1;
        globalThis.window.speechSynthesis.paused = false;
      },
      speak: (utterance) => {
        spokenUtterances.push(utterance);
        if (utterance.voice && failingVoiceNames.has(utterance.voice.name)) {
          utterance.onerror?.({ error: 'synthesis-failed' });
          return;
        }
        utterance.onstart?.();
        utterance.onend?.();
      },
      addEventListener: (event, cb) => {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event).add(cb);
      },
      removeEventListener: (event, cb) => {
        listeners.get(event)?.delete(cb);
      },
    },
  };

  globalThis.SpeechSynthesisUtterance = MockUtterance;

  return {
    setVoices(nextVoices) {
      voices = nextVoices;
      for (const cb of listeners.get('voiceschanged') || []) {
        cb();
      }
    },
    getListenerCount: (event) => listeners.get(event)?.size || 0,
    getStats: () => ({ canceled, pausedCount, resumedCount, spokenUtterances }),
  };
}

test('normalizeBrowserVoices excludes non-local Online voices and keeps working local voices', () => {
  clearFailedBrowserVoices();
  const raw = [
    { name: 'Microsoft Ananya Online (Natural)', voiceURI: 'Ananya', lang: 'hi-IN', localService: false },
    { name: 'Microsoft Swara Online (Natural)', voiceURI: 'Swara', lang: 'hi-IN', localService: false },
    { name: 'Microsoft David', voiceURI: 'David', lang: 'en-US', localService: true },
    { name: 'Android French', voiceURI: 'fr-voice', lang: 'fr_FR', localService: true },
    { name: '', lang: 'en-US', localService: true },
  ];

  const result = normalizeBrowserVoices(raw);
  assert.equal(result.length, 2);
  assert.equal(result.some((v) => v.languageFamily === 'hi'), false);
  assert.equal(hasWorkingLocalVoice(raw, 'hi'), false);
  assert.equal(hasWorkingLocalVoice(raw, 'en'), true);

  const frenchVoice = result.find((v) => v.languageFamily === 'fr');
  assert.equal(frenchVoice.language, 'fr-FR');
  assert.equal(frenchVoice.languageName, 'French');
});

test('hasWorkingLocalVoice detects installed local Hindi voices when present', () => {
  clearFailedBrowserVoices();
  const raw = [
    { name: 'Microsoft Kalpana', voiceURI: 'Kalpana', lang: 'hi-IN', localService: true },
    { name: 'Microsoft David', voiceURI: 'David', lang: 'en-US', localService: true },
  ];

  assert.equal(hasWorkingLocalVoice(raw, 'hi'), true);
  const result = normalizeBrowserVoices(raw);
  assert.equal(result.filter((v) => v.languageFamily === 'hi').length, 1);
});

test('subscribeToBrowserVoices handles async voiceschanged loading and unsubscribes cleanly', () => {
  clearFailedBrowserVoices();
  const mock = setupMockWindow({ initialVoices: [] });
  let receivedLocal = [];
  let receivedRaw = [];

  const unsubscribe = subscribeToBrowserVoices((localVoices, rawVoices) => {
    receivedLocal = localVoices;
    receivedRaw = rawVoices;
  });

  assert.equal(receivedLocal.length, 0);
  assert.equal(mock.getListenerCount('voiceschanged'), 1);

  mock.setVoices([
    { name: 'Microsoft Zira', voiceURI: 'Microsoft Zira', lang: 'en-US', localService: true },
    { name: 'Microsoft Ananya Online (Natural)', voiceURI: 'Ananya', lang: 'hi-IN', localService: false },
  ]);

  assert.equal(receivedRaw.length, 2);
  assert.equal(receivedLocal.length, 1);
  assert.equal(getBrowserVoices().length, 1);

  unsubscribe();
  assert.equal(mock.getListenerCount('voiceschanged'), 0);
});

test('speakWithBrowser uses local voice and supports pause/resume controls', () => {
  clearFailedBrowserVoices();
  const mock = setupMockWindow({
    initialVoices: [{ name: 'Microsoft Aria', voiceURI: 'Microsoft Aria', lang: 'en-US', localService: true }],
    speaking: false,
  });

  const [voiceObj] = getBrowserVoices();
  let started = false;
  let ended = false;

  speakWithBrowser({
    text: 'Testing browser playback',
    voiceObj,
    onStart: () => {
      started = true;
    },
    onEnd: () => {
      ended = true;
    },
  });

  globalThis.window.speechSynthesis.speaking = true;
  pauseBrowserSpeech();
  resumeBrowserSpeech();

  const stats = mock.getStats();
  assert.equal(stats.canceled, 0);
  assert.equal(stats.spokenUtterances.length, 1);
  assert.equal(stats.spokenUtterances[0].text, 'Testing browser playback');
  assert.equal(stats.spokenUtterances[0].voice.name, 'Microsoft Aria');
  assert.equal(stats.spokenUtterances[0].lang, 'en-US');
  assert.equal(stats.pausedCount, 1);
  assert.equal(stats.resumedCount, 1);
  assert.equal(started, true);
  assert.equal(ended, true);
});

test('speakWithBrowser refuses non-local Online Hindi voices without repeatedly retrying or switching language', () => {
  clearFailedBrowserVoices();
  const mock = setupMockWindow({
    initialVoices: [
      { name: 'Microsoft Ananya Online (Natural)', voiceURI: 'Ananya', lang: 'hi-IN', localService: false },
      { name: 'Microsoft David', voiceURI: 'David', lang: 'en-US', localService: true },
    ],
  });

  const onlineHindiObj = {
    name: 'Ananya::hi-IN::0',
    displayName: 'Microsoft Ananya Online (Natural)',
    language: 'hi-IN',
    languageFamily: 'hi',
    languageName: 'Hindi',
    localService: false,
    _voiceURI: 'Ananya',
  };

  const errors = [];
  speakWithBrowser({
    text: 'Namaste',
    voiceObj: onlineHindiObj,
    onError: (err) => errors.push(err.message),
  });

  assert.equal(mock.getStats().spokenUtterances.length, 0);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Browser Hindi speech is unavailable/i);
});

test('speakWithBrowser does not retry a local voice after it fails synthesis', () => {
  clearFailedBrowserVoices();
  const mock = setupMockWindow({
    initialVoices: [
      { name: 'Microsoft Kalpana', voiceURI: 'Kalpana', lang: 'hi-IN', localService: true },
    ],
    failingVoiceNames: new Set(['Microsoft Kalpana']),
  });

  const [hindiVoice] = getBrowserVoices();
  const errors = [];

  speakWithBrowser({
    text: 'Namaste',
    voiceObj: hindiVoice,
    onError: (err) => errors.push(err.message),
  });

  assert.equal(mock.getStats().spokenUtterances.length, 1);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Browser Hindi speech is unavailable/i);

  // Calling again does not re-invoke speechSynthesis.speak for the failed voice
  speakWithBrowser({
    text: 'Namaste again',
    voiceObj: hindiVoice,
    onError: (err) => errors.push(err.message),
  });

  assert.equal(mock.getStats().spokenUtterances.length, 1);
  assert.equal(errors.length, 2);
});

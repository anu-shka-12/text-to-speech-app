import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../app.js';
import { validateTtsInput } from '../utils/validators.js';
import { buildSsml } from '../utils/ssml.js';
import {
  clearVoicesCache,
  fetchVoices,
  isExternalTtsConfigured,
  normalizeProviderVoices,
  synthesizeSpeech,
} from '../services/ttsService.js';

const SAMPLE_PROVIDER_VOICES = [
  {
    ShortName: 'en-US-JennyNeural',
    DisplayName: 'Jenny',
    Locale: 'en-US',
    LocaleName: 'English (United States)',
    Gender: 'Female',
  },
  {
    ShortName: 'hi-IN-SwaraNeural',
    DisplayName: 'Swara',
    Locale: 'hi-IN',
    LocaleName: 'Hindi (India)',
    Gender: 'Female',
  },
  {
    ShortName: 'ja-JP-NanamiNeural',
    DisplayName: 'Nanami',
    Locale: 'ja-JP',
    LocaleName: 'Japanese (Japan)',
    Gender: 'Female',
  },
];

test('validateTtsInput rejects empty, over-limit, and control-character inputs', () => {
  assert.throws(
    () => validateTtsInput({ text: '   ', language: 'en-US', voice: 'en-US-JennyNeural' }),
    (err) => err.statusCode === 400 && err.code === 'EMPTY_TEXT'
  );

  assert.throws(
    () =>
      validateTtsInput({
        text: 'a'.repeat(5001),
        language: 'en-US',
        voice: 'en-US-JennyNeural',
      }),
    (err) => err.statusCode === 400 && err.code === 'TEXT_TOO_LONG'
  );

  assert.throws(
    () =>
      validateTtsInput({
        text: 'Hello\x00World',
        language: 'en-US',
        voice: 'en-US-JennyNeural',
      }),
    (err) => err.statusCode === 400 && err.code === 'UNSUPPORTED_CHARACTERS'
  );

  assert.throws(
    () =>
      validateTtsInput({
        text: 'Hello world',
        language: 'ja-JP',
        voice: 'ja-JP-NanamiNeural',
      }),
    (err) => err.statusCode === 400 && err.code === 'UNSUPPORTED_LANGUAGE'
  );
});

test('buildSsml safely escapes XML special characters', () => {
  const ssml = buildSsml({
    text: 'Tom & Jerry <100%> "Test"',
    language: 'en-US',
    voice: 'en-US-JennyNeural',
  });
  assert.match(ssml, /Tom &amp; Jerry &lt;100%&gt; &quot;Test&quot;/);
});

test('normalizeProviderVoices filters out unsupported languages and extracts metadata', () => {
  const normalized = normalizeProviderVoices(SAMPLE_PROVIDER_VOICES);
  assert.equal(normalized.length, 2);
  assert.deepEqual(normalized[0], {
    name: 'en-US-JennyNeural',
    displayName: 'Jenny',
    language: 'en-US',
    languageFamily: 'en',
    languageName: 'English',
    gender: 'Female',
    accent: 'United States',
  });
  assert.equal(normalized[1].languageName, 'Hindi');
});

test('ttsService works without external credentials by returning browser mode defaults', async () => {
  clearVoicesCache();
  const emptyEnv = { TTS_API_KEY: '', TTS_REGION: '' };
  assert.equal(isExternalTtsConfigured(emptyEnv), false);

  const voices = await fetchVoices({ env: emptyEnv });
  assert.deepEqual(voices, []);

  const result = await synthesizeSpeech(
    { text: 'Hello', language: 'en-US', voice: 'Browser Voice' },
    { env: emptyEnv }
  );
  assert.equal(result, null);
});

test('ttsService maps 401 invalid credentials and network errors when optional provider is configured', async () => {
  clearVoicesCache();
  const validEnv = { TTS_API_KEY: 'real-test-key', TTS_REGION: 'eastus' };

  await assert.rejects(
    () =>
      fetchVoices({
        env: validEnv,
        fetchFn: async () => new Response('Unauthorized', { status: 401 }),
      }),
    (err) => err.statusCode === 401 && err.code === 'INVALID_CREDENTIALS'
  );

  clearVoicesCache();
  await assert.rejects(
    () =>
      fetchVoices({
        env: validEnv,
        fetchFn: async () => {
          throw new Error('ECONNREFUSED');
        },
      }),
    (err) => err.statusCode === 503 && err.code === 'PROVIDER_CONNECTION_ERROR'
  );
});

test('ttsService validates voice ownership and returns audio buffer when optional provider succeeds', async () => {
  clearVoicesCache();
  const validEnv = { TTS_API_KEY: 'real-test-key', TTS_REGION: 'eastus' };
  const fakeMp3Bytes = Uint8Array.from([0x49, 0x44, 0x33, 0x04, 0x00]);

  const mockFetch = async (url) => {
    if (url.endsWith('/cognitiveservices/voices/list')) {
      return new Response(JSON.stringify(SAMPLE_PROVIDER_VOICES), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(fakeMp3Bytes, {
      status: 200,
      headers: { 'Content-Type': 'audio/mpeg' },
    });
  };

  await assert.rejects(
    () =>
      synthesizeSpeech(
        { text: 'Hello', language: 'en-US', voice: 'hi-IN-SwaraNeural' },
        { env: validEnv, fetchFn: mockFetch }
      ),
    (err) => err.statusCode === 400 && err.code === 'VOICE_LANGUAGE_MISMATCH'
  );

  const result = await synthesizeSpeech(
    { text: 'Hello', language: 'en-US', voice: 'en-US-JennyNeural' },
    { env: validEnv, fetchFn: mockFetch }
  );
  assert.equal(result.contentType, 'audio/mpeg');
  assert.equal(result.format, 'mp3');
  assert.ok(Buffer.isBuffer(result.audioBuffer));
  assert.equal(result.audioBuffer.length, fakeMp3Bytes.length);
});

test('HTTP endpoints work in default browser mode without external credentials', async () => {
  process.env.NODE_ENV = 'test';
  const app = createApp({
    getTtsConfig: () => null,
    fetchVoices: async () => [],
    synthesizeSpeech: async () => null,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.mode, 'browser');

    const voicesRes = await fetch(`${baseUrl}/api/voices`);
    assert.equal(voicesRes.status, 200);
    const voicesBody = await voicesRes.json();
    assert.equal(voicesBody.mode, 'browser');
    assert.deepEqual(voicesBody.voices, []);

    const badContentTypeRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'hello',
    });
    assert.equal(badContentTypeRes.status, 400);

    const emptyTextRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '', language: 'en-US', voice: 'Browser Voice' }),
    });
    assert.equal(emptyTextRes.status, 400);

    const ttsRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Hello welcome',
        language: 'en-US',
        voice: 'Browser Voice',
      }),
    });
    assert.equal(ttsRes.status, 200);
    const ttsBody = await ttsRes.json();
    assert.equal(ttsBody.mode, 'browser');
    assert.equal(ttsBody.validated, true);

    const notFoundRes = await fetch(`${baseUrl}/api/unknown`);
    assert.equal(notFoundRes.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('HTTP endpoints return audio/mpeg when optional provider is configured', async () => {
  process.env.NODE_ENV = 'test';
  const app = createApp({
    getTtsConfig: () => ({ apiKey: 'test', region: 'eastus', endpoint: 'https://eastus.tts.speech.microsoft.com' }),
    fetchVoices: async () => normalizeProviderVoices(SAMPLE_PROVIDER_VOICES),
    synthesizeSpeech: async () => ({
      audioBuffer: Buffer.from([1, 2, 3, 4]),
      contentType: 'audio/mpeg',
      format: 'mp3',
    }),
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const ttsRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'Hello welcome',
        language: 'en-US',
        voice: 'en-US-JennyNeural',
      }),
    });
    assert.equal(ttsRes.status, 200);
    assert.equal(ttsRes.headers.get('content-type'), 'audio/mpeg');
    assert.equal(ttsRes.headers.get('x-audio-format'), 'mp3');
    const audioBytes = new Uint8Array(await ttsRes.arrayBuffer());
    assert.equal(audioBytes.length, 4);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

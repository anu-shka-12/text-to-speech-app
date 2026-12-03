const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

function buildUrl(path) {
  return `${API_BASE_URL}${path}`;
}

/**
 * Parse an error response from the backend into a readable Error object.
 */
async function parseErrorResponse(response, fallbackMessage) {
  let message = fallbackMessage;
  let code = 'API_ERROR';

  try {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await response.json();
      if (data && data.error) {
        message = data.error;
      }
      if (data && data.code) {
        code = data.code;
      }
    }
  } catch {
    // Keep fallback message if response body is not valid JSON
  }

  const error = new Error(message);
  error.status = response.status;
  error.code = code;
  return error;
}

/**
 * Check backend health status.
 */
export async function checkHealth() {
  try {
    const response = await fetch(buildUrl('/api/health'));
    if (!response.ok) {
      throw await parseErrorResponse(response, 'Backend service is unavailable.');
    }
    return await response.json();
  } catch (error) {
    if (error.status) throw error;
    const netError = new Error('Unable to reach the backend server. Please verify it is running.');
    netError.code = 'NETWORK_ERROR';
    throw netError;
  }
}

/**
 * Fetch available voices and active mode from the backend.
 */
export async function fetchVoices() {
  try {
    const response = await fetch(buildUrl('/api/voices'));
    if (!response.ok) {
      throw await parseErrorResponse(response, 'Failed to load available voices.');
    }
    const data = await response.json();
    return {
      mode: data.mode || 'provider',
      voices: Array.isArray(data.voices) ? data.voices : [],
    };
  } catch (error) {
    if (error.status) throw error;
    const netError = new Error('Network error while connecting to the backend.');
    netError.code = 'NETWORK_ERROR';
    throw netError;
  }
}

/**
 * Validate/generate speech via POST /api/tts.
 * Returns { mode: 'browser', ... } when using browser playback,
 * or { mode: 'provider', audioBlob, contentType, format } when backend returns audio.
 */
export async function generateSpeech({ text, language, voice }) {
  try {
    const response = await fetch(buildUrl('/api/tts'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text, language, voice }),
    });

    if (!response.ok) {
      throw await parseErrorResponse(response, 'Failed to generate speech.');
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await response.json();
      return {
        mode: data.mode || 'browser',
        ...data,
      };
    }

    const audioBlob = await response.blob();
    if (!audioBlob || audioBlob.size === 0) {
      const emptyError = new Error('Received empty audio data from server.');
      emptyError.code = 'EMPTY_AUDIO';
      throw emptyError;
    }

    const resolvedType = contentType || audioBlob.type || 'audio/mpeg';
    const headerFormat = response.headers.get('x-audio-format');
    const format = headerFormat || (resolvedType.includes('wav') ? 'wav' : 'mp3');

    return {
      mode: 'provider',
      audioBlob,
      contentType: resolvedType,
      format,
    };
  } catch (error) {
    if (error.status || error.code === 'EMPTY_AUDIO') {
      throw error;
    }
    const netError = new Error(
      'Network error while generating speech. Please check your connection and try again.'
    );
    netError.code = 'NETWORK_ERROR';
    throw netError;
  }
}

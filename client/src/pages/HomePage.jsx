import { useEffect, useMemo, useRef, useState } from 'react';
import TextInput from '../components/TextInput.jsx';
import LanguageSelector from '../components/LanguageSelector.jsx';
import VoiceSelector from '../components/VoiceSelector.jsx';
import GenerateButton from '../components/GenerateButton.jsx';
import AudioPlayer from '../components/AudioPlayer.jsx';
import DownloadButton from '../components/DownloadButton.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { fetchVoices, generateSpeech } from '../services/ttsApi.js';
import {
  getBrowserVoices,
  hasWorkingLocalVoice,
  isBrowserSpeechSupported,
  pauseBrowserSpeech,
  resumeBrowserSpeech,
  speakWithBrowser,
  stopBrowserSpeech,
  subscribeToBrowserVoices,
} from '../services/browserSpeech.js';
import { SUPPORTED_LANGUAGES, validateSpeechRequest } from '../utils/validation.js';

const LANGUAGE_ORDER = Object.keys(SUPPORTED_LANGUAGES);

export default function HomePage() {
  const [text, setText] = useState('');
  const [voices, setVoices] = useState([]);
  const [selectedLanguage, setSelectedLanguage] = useState('');
  const [selectedVoice, setSelectedVoice] = useState('');
  const [loadingVoices, setLoadingVoices] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  const [speechMode, setSpeechMode] = useState('browser');
  const [hindiLocalChecked, setHindiLocalChecked] = useState(false);
  const [hasHindiLocalVoice, setHasHindiLocalVoice] = useState(false);
  const [generatedAudio, setGeneratedAudio] = useState(null);
  const [browserSessionStarted, setBrowserSessionStarted] = useState(false);
  const [isBrowserSpeaking, setIsBrowserSpeaking] = useState(false);
  const [isBrowserPaused, setIsBrowserPaused] = useState(false);

  const unsubscribeVoicesRef = useRef(null);

  // Derive available languages from the active working voices (provider or local browser)
  const availableLanguages = useMemo(() => {
    const languageMap = new Map();
    for (const voice of voices) {
      if (voice.languageFamily && !languageMap.has(voice.languageFamily)) {
        languageMap.set(
          voice.languageFamily,
          voice.languageName || SUPPORTED_LANGUAGES[voice.languageFamily] || voice.languageFamily
        );
      }
    }

    return Array.from(languageMap.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => {
        const indexA = LANGUAGE_ORDER.indexOf(a.code);
        const indexB = LANGUAGE_ORDER.indexOf(b.code);
        if (indexA !== -1 && indexB !== -1) return indexA - indexB;
        if (indexA !== -1) return -1;
        if (indexB !== -1) return 1;
        return a.name.localeCompare(b.name);
      });
  }, [voices]);

  // Filter voices to match the currently selected language
  const filteredVoices = useMemo(() => {
    if (!selectedLanguage) return [];
    return voices.filter((v) => v.languageFamily === selectedLanguage);
  }, [voices, selectedLanguage]);

  const activeVoice = useMemo(
    () => filteredVoices.find((v) => v.name === selectedVoice) || null,
    [filteredVoices, selectedVoice]
  );

  // Keep selectedLanguage and selectedVoice synchronized when voices change
  useEffect(() => {
    if (availableLanguages.length === 0) {
      setSelectedLanguage('');
      setSelectedVoice('');
      return;
    }

    const langStillValid = availableLanguages.some((lang) => lang.code === selectedLanguage);
    const nextLang = langStillValid ? selectedLanguage : availableLanguages[0].code;
    if (nextLang !== selectedLanguage) {
      setSelectedLanguage(nextLang);
    }
  }, [availableLanguages, selectedLanguage]);

  useEffect(() => {
    if (filteredVoices.length === 0) {
      setSelectedVoice('');
      return;
    }

    const voiceStillValid = filteredVoices.some((v) => v.name === selectedVoice);
    if (!voiceStillValid) {
      setSelectedVoice(filteredVoices[0].name);
    }
  }, [filteredVoices, selectedVoice]);

  function startBrowserVoiceSubscription(isStillActive = () => true) {
    unsubscribeVoicesRef.current?.();
    unsubscribeVoicesRef.current = subscribeToBrowserVoices((localVoices, rawVoices) => {
      if (!isStillActive()) return;
      setVoices(localVoices);
      setHasHindiLocalVoice(hasWorkingLocalVoice(rawVoices, 'hi'));
      setHindiLocalChecked(true);
    });
  }

  // Load voices from backend; fall back to working local browser voices when backend TTS is not configured
  useEffect(() => {
    let active = true;

    async function loadInitialVoices() {
      setLoadingVoices(true);
      setError('');
      try {
        const result = await fetchVoices();
        if (!active) return;

        if (result.mode === 'provider' && result.voices.length > 0) {
          setSpeechMode('provider');
          setVoices(result.voices);
        } else {
          setSpeechMode('browser');
          if (isBrowserSpeechSupported()) {
            startBrowserVoiceSubscription(() => active);
          } else {
            setError('Browser Web Speech API is not supported in this browser.');
          }
        }
      } catch (err) {
        if (!active) return;
        setSpeechMode('browser');
        if (isBrowserSpeechSupported()) {
          startBrowserVoiceSubscription(() => active);
        }
        if (err.code !== 'NETWORK_ERROR') {
          setError(err.message || 'Unable to load voices from the TTS service.');
        }
      } finally {
        if (active) {
          setLoadingVoices(false);
        }
      }
    }

    loadInitialVoices();

    return () => {
      active = false;
      unsubscribeVoicesRef.current?.();
      stopBrowserSpeech();
    };
  }, []);

  // Revoke previous audio Object URL when replaced or unmounted
  useEffect(() => {
    return () => {
      if (generatedAudio?.audioUrl) {
        URL.revokeObjectURL(generatedAudio.audioUrl);
      }
    };
  }, [generatedAudio]);

  function runBrowserSpeech() {
    let targetVoice = activeVoice;
    let targetLanguage = activeVoice?.language || selectedLanguage;
    let targetVoiceName = selectedVoice;

    if (!targetVoice && voices.length === 0) {
      const currentBrowserVoices = getBrowserVoices();
      if (currentBrowserVoices.length > 0) {
        setVoices(currentBrowserVoices);
        targetVoice = currentBrowserVoices[0];
        targetLanguage = targetVoice.language;
        targetVoiceName = targetVoice.name;
      }
    }

    const validationError = validateSpeechRequest({
      text,
      language: targetLanguage,
      voice: targetVoiceName,
    });

    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setBrowserSessionStarted(true);
    speakWithBrowser({
      text: text.trim(),
      voiceObj: targetVoice,
      onStart: () => {
        setIsBrowserSpeaking(true);
        setIsBrowserPaused(false);
      },
      onPause: () => {
        setIsBrowserPaused(true);
      },
      onResume: () => {
        setIsBrowserPaused(false);
      },
      onEnd: () => {
        setIsBrowserSpeaking(false);
        setIsBrowserPaused(false);
      },
      onError: (err) => {
        setIsBrowserSpeaking(false);
        setIsBrowserPaused(false);
        // Refresh working local voices so failed voices are removed from dropdown
        setVoices(getBrowserVoices());
        setError(err.message);
      },
    });
  }

  function handleClearText() {
    setText('');
    setError('');
    stopBrowserSpeech();
    setIsBrowserSpeaking(false);
    setIsBrowserPaused(false);
    setBrowserSessionStarted(false);
    setGeneratedAudio(null);
  }

  async function handleGenerateSpeech() {
    setError('');

    const validationError = validateSpeechRequest({
      text,
      language: activeVoice?.language || selectedLanguage,
      voice: selectedVoice,
    });

    if (validationError) {
      setError(validationError);
      return;
    }

    setIsGenerating(true);
    try {
      const result = await generateSpeech({
        text: text.trim(),
        language: activeVoice.language,
        voice: activeVoice.name,
      });

      if (result.mode === 'provider' && result.audioBlob) {
        const audioUrl = URL.createObjectURL(result.audioBlob);
        setSpeechMode('provider');
        setGeneratedAudio({
          audioBlob: result.audioBlob,
          audioUrl,
          format: result.format,
          language: activeVoice.language,
          voice: activeVoice.name,
        });
      } else {
        setSpeechMode('browser');
        setGeneratedAudio(null);
        runBrowserSpeech();
      }
    } catch (err) {
      if (err.code === 'NETWORK_ERROR' && speechMode === 'browser' && isBrowserSpeechSupported()) {
        runBrowserSpeech();
      } else {
        setError(err.message || 'Failed to generate speech.');
      }
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <main className="page-container">
      <section className="tts-card" aria-labelledby="app-title">
        <header className="card-header">
          <h1 id="app-title" className="app-title">
            Text-to-Speech Converter
          </h1>
          <p className="app-subtitle">
            Enter your text, choose a supported language and voice, then generate and listen to
            speech.
          </p>
        </header>

        <ErrorMessage message={error} onDismiss={() => setError('')} />

        {speechMode === 'browser' && (
          <div className="fallback-banner">
            <span>
              {hindiLocalChecked && !hasHindiLocalVoice
                ? 'Browser fallback active using working local device voices. No working local Hindi voice was detected on this device (online browser voices are excluded). Configure TTS_API_KEY and TTS_REGION in .env to enable Hindi speech via the backend TTS provider.'
                : 'Using Browser Web Speech API for live speech playback with local device voices.'}
            </span>
          </div>
        )}

        <div className="card-body">
          <TextInput
            text={text}
            onChange={(nextText) => {
              setText(nextText);
              if (error) setError('');
            }}
            onClear={handleClearText}
            disabled={isGenerating}
          />

          <div className="selectors-grid">
            <LanguageSelector
              languages={availableLanguages}
              selectedLanguage={selectedLanguage}
              onChange={(lang) => {
                setSelectedLanguage(lang);
                if (error) setError('');
              }}
              disabled={isGenerating}
              loading={loadingVoices}
            />

            <VoiceSelector
              voices={filteredVoices}
              selectedVoice={selectedVoice}
              onChange={(voiceName) => {
                setSelectedVoice(voiceName);
                if (error) setError('');
              }}
              disabled={isGenerating}
              loading={loadingVoices}
            />
          </div>

          <div className="actions-row">
            <GenerateButton
              onClick={handleGenerateSpeech}
              loading={isGenerating}
              disabled={loadingVoices}
            />

            {speechMode === 'provider' && generatedAudio && (
              <DownloadButton
                audioBlob={generatedAudio.audioBlob}
                audioFormat={generatedAudio.format}
                language={generatedAudio.language}
                voice={generatedAudio.voice}
                disabled={isGenerating}
                onError={(msg) => setError(msg)}
              />
            )}
          </div>

          <AudioPlayer
            audioUrl={speechMode === 'provider' ? generatedAudio?.audioUrl : ''}
            browserPlayback={
              speechMode === 'browser' && browserSessionStarted
                ? {
                    active: true,
                    isSpeaking: isBrowserSpeaking,
                    isPaused: isBrowserPaused,
                    onPlay: runBrowserSpeech,
                    onPause: () => {
                      pauseBrowserSpeech();
                      setIsBrowserPaused(true);
                    },
                    onResume: () => {
                      resumeBrowserSpeech();
                      setIsBrowserPaused(false);
                    },
                    onStop: () => {
                      stopBrowserSpeech();
                      setIsBrowserSpeaking(false);
                      setIsBrowserPaused(false);
                    },
                  }
                : null
            }
            onError={(msg) => setError(msg)}
          />
        </div>
      </section>
    </main>
  );
}

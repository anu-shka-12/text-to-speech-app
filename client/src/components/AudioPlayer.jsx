import { useEffect, useRef, useState } from 'react';

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function AudioPlayer({ audioUrl, browserPlayback, onError }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    const audio = audioRef.current;
    if (audio && audioUrl) {
      audio.volume = volume;
      audio.load();
    }
  }, [audioUrl]);

  if (!audioUrl && !browserPlayback?.active) {
    return null;
  }

  if (!audioUrl && browserPlayback?.active) {
    const { isSpeaking, isPaused, onPlay, onPause, onResume, onStop } = browserPlayback;
    const statusLabel = isPaused
      ? 'Playback paused'
      : isSpeaking
        ? 'Speaking...'
        : 'Ready for playback';

    return (
      <div className="audio-player" aria-label="Browser speech playback controls">
        <div className="player-controls">
          <div className="player-buttons">
            {isPaused ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={onResume}
                aria-label="Resume speech"
              >
                Resume
              </button>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                onClick={onPlay}
                disabled={isSpeaking}
                aria-label="Play speech"
              >
                Play
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              onClick={onPause}
              disabled={!isSpeaking || isPaused}
              aria-label="Pause speech"
            >
              Pause
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={onStop}
              disabled={!isSpeaking && !isPaused}
              aria-label="Stop speech"
            >
              Stop
            </button>
          </div>
          <span className="time-readout">{statusLabel}</span>
        </div>
      </div>
    );
  }

  function handlePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.play().catch(() => {
      onError?.('Unable to play the generated audio.');
    });
  }

  function handlePause() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
  }

  function handleSeek(e) {
    const nextTime = Number(e.target.value);
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  }

  function handleVolumeChange(e) {
    const nextVolume = Number(e.target.value);
    setVolume(nextVolume);
    if (audioRef.current) {
      audioRef.current.volume = nextVolume;
    }
  }

  return (
    <div className="audio-player" aria-label="Generated speech audio player">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => onError?.('Failed to load the generated audio stream.')}
      />

      <div className="player-controls">
        <div className="player-buttons">
          <button
            type="button"
            className="btn-secondary"
            onClick={handlePlay}
            disabled={isPlaying}
            aria-label="Play audio"
          >
            Play
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={handlePause}
            disabled={!isPlaying}
            aria-label="Pause audio"
          >
            Pause
          </button>
        </div>

        <div className="player-seek">
          <label htmlFor="audio-seek" className="sr-only">
            Seek audio progress
          </label>
          <input
            id="audio-seek"
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={handleSeek}
            disabled={!duration}
          />
          <span className="time-readout">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>

        <div className="player-volume">
          <label htmlFor="audio-volume" className="volume-label">
            Vol
          </label>
          <input
            id="audio-volume"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={handleVolumeChange}
            aria-label="Volume"
          />
        </div>
      </div>
    </div>
  );
}

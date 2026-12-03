function formatVoiceOption(voice) {
  const details = [voice.language];
  if (voice.accent) details.push(voice.accent);
  if (voice.gender) details.push(voice.gender);
  return `${voice.displayName} (${details.join(' • ')})`;
}

export default function VoiceSelector({
  voices,
  selectedVoice,
  onChange,
  disabled,
  loading,
}) {
  const activeVoice = voices.find((v) => v.name === selectedVoice) || null;

  return (
    <div className="field-group">
      <label htmlFor="voice-select" className="field-label">
        Voice
      </label>
      <select
        id="voice-select"
        className="select-input"
        value={selectedVoice}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled || loading || voices.length === 0}
      >
        {loading && <option value="">Loading voices...</option>}
        {!loading && voices.length === 0 && (
          <option value="">No voices available for selected language</option>
        )}
        {!loading &&
          voices.map((voice) => (
            <option key={voice.name} value={voice.name}>
              {formatVoiceOption(voice)}
            </option>
          ))}
      </select>

      {activeVoice && (
        <div className="voice-meta" aria-label="Selected voice details">
          <span>
            <strong>Name:</strong> {activeVoice.displayName}
          </span>
          <span>
            <strong>Language:</strong> {activeVoice.language}
          </span>
          {activeVoice.gender && (
            <span>
              <strong>Gender:</strong> {activeVoice.gender}
            </span>
          )}
          {activeVoice.accent && (
            <span>
              <strong>Accent:</strong> {activeVoice.accent}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

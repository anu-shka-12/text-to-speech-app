import { MAX_TEXT_LENGTH, getTextStats } from '../utils/validation.js';

export default function TextInput({ text, onChange, onClear, disabled }) {
  const { charCount, wordCount } = getTextStats(text);
  const isOverLimit = charCount > MAX_TEXT_LENGTH;

  return (
    <div className="field-group">
      <div className="field-header">
        <label htmlFor="tts-text-input" className="field-label">
          Text to Convert
        </label>
        <button
          type="button"
          className="btn-link"
          onClick={onClear}
          disabled={disabled || text.length === 0}
        >
          Clear text
        </button>
      </div>

      <textarea
        id="tts-text-input"
        className={`text-area ${isOverLimit ? 'text-area--error' : ''}`}
        rows={6}
        placeholder="Enter or paste your text here (up to 5,000 characters)..."
        value={text}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        aria-invalid={isOverLimit}
        aria-describedby="text-stats"
      />

      <div id="text-stats" className="text-stats">
        <span className={isOverLimit ? 'stat-error' : ''}>
          {charCount.toLocaleString()} / {MAX_TEXT_LENGTH.toLocaleString()} characters
        </span>
        <span>
          {wordCount.toLocaleString()} {wordCount === 1 ? 'word' : 'words'}
        </span>
      </div>

      {isOverLimit && (
        <p className="inline-warning">
          Character limit exceeded by {(charCount - MAX_TEXT_LENGTH).toLocaleString()} characters.
        </p>
      )}
    </div>
  );
}

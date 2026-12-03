export default function LanguageSelector({
  languages,
  selectedLanguage,
  onChange,
  disabled,
  loading,
}) {
  return (
    <div className="field-group">
      <label htmlFor="language-select" className="field-label">
        Language
      </label>
      <select
        id="language-select"
        className="select-input"
        value={selectedLanguage}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled || loading || languages.length === 0}
      >
        {loading && <option value="">Loading languages...</option>}
        {!loading && languages.length === 0 && (
          <option value="">No supported languages available</option>
        )}
        {!loading &&
          languages.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.name}
            </option>
          ))}
      </select>
    </div>
  );
}

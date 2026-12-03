export default function GenerateButton({ onClick, loading, disabled }) {
  return (
    <button
      type="button"
      className="btn-primary"
      onClick={onClick}
      disabled={disabled || loading}
    >
      {loading ? (
        <span className="btn-loading">
          <span className="spinner" aria-hidden="true" />
          Generating Speech...
        </span>
      ) : (
        'Generate Speech'
      )}
    </button>
  );
}

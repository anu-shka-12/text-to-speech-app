function buildFilename(language, voice, format) {
  const safeLang = (language || 'speech').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const safeVoice = (voice || 'voice')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const timestamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `speech-${safeLang}-${safeVoice}-${timestamp}.${format || 'mp3'}`;
}

export default function DownloadButton({
  audioBlob,
  audioFormat,
  language,
  voice,
  disabled,
  onError,
}) {
  if (!audioBlob) return null;

  function handleDownload() {
    try {
      if (!(audioBlob instanceof Blob) || audioBlob.size === 0) {
        throw new Error('No valid audio file is available to download.');
      }

      const downloadUrl = URL.createObjectURL(audioBlob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = buildFilename(language, voice, audioFormat);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (error) {
      onError?.(error.message || 'Failed to download the audio file.');
    }
  }

  return (
    <button
      type="button"
      className="btn-outline"
      onClick={handleDownload}
      disabled={disabled}
    >
      Download Audio ({(audioFormat || 'mp3').toUpperCase()})
    </button>
  );
}

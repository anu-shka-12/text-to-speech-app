# Text-to-Speech Web Application

## 1. Project Introduction

A responsive full-stack Text-to-Speech (TTS) web application built with **React.js**, **Node.js**, and **Express.js**, using the **Browser Web Speech API** for live speech synthesis without requiring any external account or API key.

## 2. Problem Statement

Users often need a quick, accessible way to convert written content into spoken audio across multiple languages and voices for learning, accessibility, content review, and pronunciation checks without complex setup or paid external accounts.

## 3. Project Objectives

- Convert user-entered or pasted text (up to 5,000 characters) into spoken audio.
- Support language and voice selection dynamically using available browser voices.
- Provide clean audio playback controls (play, pause, resume, stop) and support audio file playback/download when an optional backend TTS audio stream is returned.
- Enforce client-side and server-side validation, rate limiting, CORS, and clear error handling.

## 4. Features

- **Text Input:** Enter, paste, edit, and clear text with live character count (`5,000` max) and word count.
- **Language Selection:** Dynamically displays actual languages available from active voices.
- **Voice Selection:** Updates dynamically when the selected language changes and displays voice name, language, and accent/gender metadata when available.
- **Speech Generation & Playback:** Validates input through the Express backend (`POST /api/tts`) and plays live speech via the Browser Web Speech API with Play, Pause, Resume, and Stop controls.
- **Error Handling:** Clear messages for empty text, character limit exceeded, invalid language/voice, browser voice synthesis errors, rate limits, and network/server errors.

## 5. Technology Stack

- **Frontend:** HTML5, CSS3, JavaScript (ES Modules), React.js (Vite), Fetch API, Browser Web Speech API
- **Backend:** Node.js, Express.js, dotenv, cors, express-rate-limit
- **Tools:** VS Code, Git, GitHub, Postman, npm

## 6. Project Folder Structure

```text
text-to-speech/
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── AudioPlayer.jsx
│   │   │   ├── DownloadButton.jsx
│   │   │   ├── ErrorMessage.jsx
│   │   │   ├── GenerateButton.jsx
│   │   │   ├── LanguageSelector.jsx
│   │   │   ├── TextInput.jsx
│   │   │   └── VoiceSelector.jsx
│   │   ├── pages/
│   │   │   └── HomePage.jsx
│   │   ├── services/
│   │   │   ├── browserSpeech.js
│   │   │   └── ttsApi.js
│   │   ├── utils/
│   │   │   └── validation.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── tests/
│   │   └── browserSpeech.test.js
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── controllers/
│   │   └── ttsController.js
│   ├── middleware/
│   │   ├── errorHandler.js
│   │   ├── rateLimiter.js
│   │   └── requestValidation.js
│   ├── routes/
│   │   └── ttsRoutes.js
│   ├── services/
│   │   └── ttsService.js
│   ├── tests/
│   │   └── tts.test.js
│   ├── utils/
│   │   ├── AppError.js
│   │   ├── languages.js
│   │   ├── ssml.js
│   │   └── validators.js
│   ├── app.js
│   ├── package.json
│   └── server.js
├── postman/
│   └── text-to-speech.postman_collection.json
├── .env
├── .env.example
├── .gitignore
└── README.md
```

## 7. Installation Instructions

Prerequisites:
- Node.js v20+
- npm v10+

Install dependencies for both backend and frontend:

```bash
npm --prefix server install
npm --prefix client install
```

## 8. Frontend Setup

1. Copy `client/.env.example` to `client/.env` if deploying or using a custom backend URL:
   ```env
   VITE_API_BASE_URL=http://localhost:5000
   ```
   During local Vite development, `/api` requests are proxied automatically to `http://localhost:5000` via `client/vite.config.js`.

## 9. Backend Setup

1. Copy `.env.example` to `.env` at the project root (already included for local development).
2. No external API account or key is required to run the application.

## 10. Environment Variable Configuration

Root `.env` variables:

```env
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
```

- `PORT`: Backend server port (default `5000`).
- `NODE_ENV`: `development` or `production`.
- `CLIENT_ORIGIN`: Allowed frontend origin(s) for CORS (comma-separated for multiple origins).

### Enabling Hindi & Cloud MP3 Fallback (when no local Hindi voice is installed)
Many Windows setups only expose `Microsoft Online (Natural)` Hindi voices (`localService: false`), which fail in browser Web Speech API fallback with `synthesis-failed`. The app checks `voice.localService === true` and filters out unavailable online voices.

To enable **Hindi** (and MP3 audio download) via the Express backend fallback when no local Hindi OS voice is installed, configure Microsoft Azure Speech credentials in `.env`:

```env
TTS_API_KEY=your_azure_speech_key
TTS_REGION=your_azure_region
TTS_ENDPOINT=
```

Alternatively, install a local Hindi Speech voice pack in your operating system settings (e.g., Windows **Settings > Time & language > Speech > Add voices > Hindi**).

## 11. How to Run the Application

Start the backend server (terminal 1):

```bash
npm --prefix server run dev
```

Start the React frontend (terminal 2):

```bash
npm --prefix client run dev
```

Open `http://localhost:5173` in your browser.

## 12. API Documentation

### `GET /api/health`
Check backend availability and active TTS mode.

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "message": "Text-to-Speech API is running.",
  "mode": "browser",
  "ttsConfigured": false,
  "timestamp": "2026-12-03T12:00:00.000Z"
}
```

### `GET /api/voices`
Returns active mode and provider voices (returns `{ "mode": "browser", "voices": [] }` when using Browser Web Speech API).

### `POST /api/tts`
Validates text, language, and voice inputs. Returns validated JSON metadata for Browser Web Speech API mode (or an `audio/mpeg` stream if an optional external TTS provider is configured).

**Headers:**
- `Content-Type: application/json`

**Request Body:**
```json
{
  "text": "Hello, welcome to the Text-to-Speech application.",
  "language": "en-US",
  "voice": "Browser Voice"
}
```

**Error Status Codes:**
- `400`: Empty text, text > 5000 characters, unsupported characters, missing/unsupported language or voice, invalid JSON, or invalid `Content-Type`
- `401`: Invalid optional provider credentials
- `403`: Forbidden by provider or CORS policy
- `404`: Route not found
- `429`: Rate limit exceeded
- `500`: Internal server error
- `503`: External provider unavailable

## 13. Testing Instructions

### Automated Tests
Run backend tests:

```bash
npm --prefix server test
```

Run frontend tests:

```bash
npm --prefix client test
```

### Frontend Production Build Check
```bash
npm --prefix client run build
```

### Postman Testing
1. Import `postman/text-to-speech.postman_collection.json` into Postman.
2. Start the backend (`npm --prefix server start`).
3. Run `Health Check`, `Get Available Voices`, `Generate Speech`, and the error test cases (`Empty Text`, `Unsupported Language`).

## 14. Deployment Information

### Backend (Render or Railway)
1. Deploy the `server/` directory as a Node.js web service.
2. Build Command: `npm install`
3. Start Command: `npm start`
4. Set environment variables in the platform dashboard:
   - `NODE_ENV=production`
   - `CLIENT_ORIGIN=https://<your-deployed-frontend-domain>`

### Frontend (Vercel or Netlify)
1. Deploy the `client/` directory.
2. Build Command: `npm run build`
3. Output Directory: `dist`
4. Set environment variable:
   - `VITE_API_BASE_URL=https://<your-deployed-backend-domain>`
5. Update `CLIENT_ORIGIN` on the backend to match the deployed frontend URL.

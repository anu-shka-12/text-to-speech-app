import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createApp } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from project root .env (or local .env if deployed standalone)
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
dotenv.config();

const PORT = Number(process.env.PORT) || 5000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`Text-to-Speech backend server listening on http://localhost:${PORT}`);
});

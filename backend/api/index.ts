import { createApp } from '../src/app.js';

// Vercel Node.js Function entrypoint (no app.listen() in serverless runtime).
const app = createApp();

export default app;

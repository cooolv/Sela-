import { writeFileSync } from 'node:fs';
// Accepts JSON or the "const firebaseConfig = {...}" snippet from Firebase
const cfg = Object.fromEntries([...(process.env.FIREBASE_CONFIG || '').matchAll(/(\w+)["']?\s*:\s*["']([^"']+)["']/g)].map(m => [m[1], m[2]]));
const missing = ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'appId'].filter(k => !cfg[k]);
if (missing.length) { console.error('::error::FIREBASE_CONFIG ناقص: ' + missing.join(', ')); process.exit(1); }
writeFileSync('www/config.js', `window.FIREBASE_CONFIG = ${JSON.stringify(cfg)};\n`);

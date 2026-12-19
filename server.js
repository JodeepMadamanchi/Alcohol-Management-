import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createStore } from './server/store.js';
import { trainAllModels } from './server/ml.js';
import { createApiRouter } from './server/routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, 'frontend');
const DIST_DIR = path.resolve(FRONTEND_DIR, 'dist');

function parseTrustProxy(raw) {
  const val = String(raw ?? '').trim();
  if (!val || val === 'false' || val === '0' || val.toLowerCase() === 'true') {
    // Default false: do not blindly trust arbitrary X-Forwarded-For headers.
    return false;
  }
  if (/^\d+$/.test(val)) {
    const hops = Number(val);
    return hops > 0 ? hops : false;
  }
  const allowedPresets = new Set(['loopback', 'linklocal', 'uniquelocal']);
  const entries = val
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 1 && allowedPresets.has(entries[0].toLowerCase())) {
    return entries[0].toLowerCase();
  }
  return entries.length > 0 ? entries : false;
}

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const host = '0.0.0.0';
  const isProd = process.env.NODE_ENV === 'production';

  const app = express();
  app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY));
  app.use(express.json({ limit: '1mb' }));

  const store = createStore();
  try {
    trainAllModels(store, 14);
  } catch (err) {
    console.warn('[CiviTrack] Initial ML training skipped:', err.message);
  }

  app.use('/api', createApiRouter(store));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: FRONTEND_DIR,
      configFile: path.resolve(FRONTEND_DIR, 'vite.config.js'),
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        port,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (fs.existsSync(DIST_DIR)) {
      app.use(express.static(DIST_DIR));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(DIST_DIR, 'index.html'));
      });
    } else {
      app.get('*', (_req, res) => {
        res.status(503).send('Frontend build not found. Run npm run build first.');
      });
    }
  }

  app.use((err, _req, res, _next) => {
    console.error('[CiviTrack] Unhandled server error:', err);
    res.status(500).json({ detail: 'Internal server error.' });
  });

  app.listen(port, host, () => {
    console.log(`[CiviTrack] Server listening on http://${host}:${port} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('[CiviTrack] Failed to start server:', err);
  process.exit(1);
});

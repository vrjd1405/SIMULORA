import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');

const key = process.env.GEMINI_API_KEY?.trim();
const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const port = Number(process.env.PORT) || 3000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

async function serveStatic(pathname, res) {
  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const resolved = path.resolve(DIST_DIR, relPath);
  if (!resolved.startsWith(DIST_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  let target = resolved;
  try {
    const info = await stat(target);
    if (info.isDirectory()) target = path.join(target, 'index.html');
  } catch {
    // SPA fallback for client routes; 404 for missing asset extensions
    if (path.extname(relPath)) {
      res.writeHead(404);
      return res.end('Not found');
    }
    target = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  return res.end(await readFile(target));
}

const server = http.createServer(async (req, res) => {
  try {
    const pathname = (req.url || '/').split('?')[0];

    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      return res.end();
    }

    if (pathname === '/api/status' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ geminiConfigured: Boolean(key), model }));
    }

    if (pathname === '/api/analyze' && req.method === 'POST') {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 24000) {
          res.writeHead(413);
          return res.end();
        }
      }

      const data = JSON.parse(body);
      let text = data.fallback;
      let source = 'rule-based';

      if (key) {
        try {
          const prompt = [
            'You are a scientific simulation analyst for SIMULORA AI, an educational digital twin lab.',
            'Analyze the telemetry JSON concisely using 3 short sections with plain text headings:',
            '1) OBSERVED TELEMETRY — cite exact measured values and elapsed ticks.',
            '2) SYSTEM DYNAMICS — explain how active parameters and environmental conditions drive the observed state.',
            '3) CONTROLLED EXPERIMENT — propose 1-2 parameter adjustments or baseline comparisons at equal ticks.',
            'Strict rules: Never fabricate numbers absent from the payload. Distinguish measured values from recommendations. Note educational model limitations where relevant.',
            `Payload: ${JSON.stringify(data)}`,
          ].join('\n');

          const r = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': key,
              },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
              }),
              signal: AbortSignal.timeout(15000),
            }
          );
          const j = await r.json();
          const candidateText = j.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidateText) {
            text = candidateText;
            source = 'gemini';
          }
        } catch {
          // Graceful deterministic fallback
        }
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ text, source, model: source === 'gemini' ? model : null }));
    }

    return await serveStatic(pathname, res);
  } catch {
    res.writeHead(400);
    return res.end('Invalid request');
  }
});

server.listen(port, () => console.log(`SIMULORA http://localhost:${port}`));

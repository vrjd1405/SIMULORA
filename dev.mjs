import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiPort = process.env.API_PORT || '3001';

const apiProc = spawn(process.execPath, ['--env-file-if-exists=.env', 'server.mjs'], {
  cwd: __dirname,
  env: { ...process.env, PORT: apiPort },
  stdio: 'inherit',
});

const viteBin = path.join(__dirname, 'node_modules', 'vite', 'bin', 'vite.js');
const viteProc = spawn(process.execPath, [viteBin], {
  cwd: __dirname,
  env: { ...process.env, API_PORT: apiPort },
  stdio: 'inherit',
});

const shutdown = () => {
  apiProc.kill();
  viteProc.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

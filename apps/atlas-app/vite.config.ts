import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { execSync } from 'node:child_process';
import fs from 'node:fs';

let commitSha = process.env.VITE_ATLAS_COMMIT_SHA || '';
if (!commitSha) {
  try {
    commitSha = execSync('git rev-parse --short HEAD', { encoding: 'utf-8' }).trim();
  } catch {
    commitSha = '0f9280d';
  }
}
const buildDate = process.env.VITE_ATLAS_BUILD_DATE || new Date().toISOString().slice(0, 10);

// HV04-R1: the frontend embeds its own build identity, produced by the
// packaging step from the same fingerprint used by the BUILD-01 manifest.
const identityPath = path.resolve(__dirname, './runtime/frontend-identity.json');
const frontendIdentity = fs.existsSync(identityPath)
  ? (JSON.parse(fs.readFileSync(identityPath, 'utf-8')) as {
      buildId?: string;
      gitCommit?: string;
      frontendSourceFingerprint?: string;
    })
  : null;
const appVersion = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, './src-tauri/tauri.conf.json'), 'utf-8'),
).version as string;

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_ATLAS_COMMIT_SHA': JSON.stringify(commitSha),
    'import.meta.env.VITE_ATLAS_BUILD_DATE': JSON.stringify(buildDate),
    'import.meta.env.VITE_ATLAS_BUILD_ID': JSON.stringify(frontendIdentity?.buildId ?? 'unknown'),
    'import.meta.env.VITE_ATLAS_FRONTEND_FINGERPRINT': JSON.stringify(
      frontendIdentity?.frontendSourceFingerprint ?? 'unknown',
    ),
    'import.meta.env.VITE_ATLAS_GIT_COMMIT': JSON.stringify(frontendIdentity?.gitCommit ?? commitSha),
    'import.meta.env.VITE_ATLAS_APP_VERSION': JSON.stringify(appVersion),
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
  },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
});


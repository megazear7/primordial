import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'child_process';
import { writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// GitHub Pages uses /primordial/. A future custom domain sets BASE_PATH=/ (or leaves it unset).
const base = process.env.BASE_PATH || '/';
const preview = process.env.VITE_PREVIEW === 'true';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function generateBuildInfo() {
  try {
    const commitHash = execSync('git rev-parse --short HEAD').toString().trim();
    const buildDate = new Date().toISOString().split('T')[0];
    const buildInfo = `export const commitHash = '${commitHash}';\nexport const buildDate = '${buildDate}';\n`;
    writeFileSync(path.join(__dirname, 'src', 'build-info.ts'), buildInfo);
  } catch {
    // If git or exec fails, use defaults
    writeFileSync(path.join(__dirname, 'src', 'build-info.ts'), `export const commitHash = 'unknown';\nexport const buildDate = 'unknown';\n`);
  }
}

export default defineConfig({
  base,
  plugins: [
    {
      name: 'build-info-generator',
      buildStart() {
        generateBuildInfo();
      },
    },
    VitePWA({
      disable: preview,
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        name: 'Primordial',
        short_name: 'Primordial',
        description: 'A watery microbial colony simulation.',
        lang: 'en',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#01080a',
        theme_color: '#021014',
        categories: ['games', 'entertainment'],
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}pr-preview(?:/|$)`)],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 800,
  },
  server: {
    host: true,
    port: 5173,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

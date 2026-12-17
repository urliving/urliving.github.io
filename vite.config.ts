import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const indexHtml = path.join(distDir, 'index.html');
          const fallbackHtml = path.join(distDir, '404.html');
          if (fs.existsSync(indexHtml)) {
            let html = fs.readFileSync(indexHtml, 'utf8');
            html = html.replace(
              /<link\s+rel="stylesheet"[^>]*href="([^"]+\.css)"[^>]*>/g,
              (fullTag, href: string) => {
                const relCssPath = href.replace(/^\//, '');
                const candidates = [
                  path.join(distDir, relCssPath),
                  path.join(distDir, 'assets', path.basename(relCssPath)),
                ];
                const found = candidates.find((p) => fs.existsSync(p));
                if (!found) return fullTag;
                const cssContent = fs.readFileSync(found, 'utf8').replace(/<\/style/gi, '<\\/style');
                return `<style>${cssContent}</style>`;
              }
            );
            fs.writeFileSync(indexHtml, html);
            fs.copyFileSync(indexHtml, fallbackHtml);
          }
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.join(distDir, '.nojekyll'), '');
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

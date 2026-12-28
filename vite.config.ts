import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import { transform as lightningTransform } from 'lightningcss';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: process.env.ELECTRON_BUILD === 'true' ? './' : '/',
    plugins: [
      react(),
      tailwindcss(),
      // Converts Tailwind v4 oklch() / color-mix(in oklab, ...) / 'in oklab' gradients
      // into universal sRGB hex/rgba fallbacks so older Android WebViews never drop borders or buttons.
      {
        name: 'legacy-android-css-colors',
        apply: 'build',
        enforce: 'post',
        generateBundle(_options, bundle): void {
          for (const [fileName, chunk] of Object.entries(bundle)) {
            if (!fileName.endsWith('.css') || chunk.type !== 'asset') continue;
            const rawCss =
              typeof chunk.source === 'string'
                ? chunk.source
                : Buffer.from(chunk.source).toString('utf-8');
            const stripped = rawCss
              // Strip color interpolation spaces (e.g. "in oklab") from Tailwind v4
              // --tw-gradient-position and CSS gradient functions so Chromium < 111
              // WebViews render linear/radial/conic gradients properly.
              // Keep @supports (color:color-mix(in lab,red,red)) INTACT so older
              // WebViews skip color-mix() overrides and use the preceding hex fallback.
              .replace(
                /(--tw-gradient-position\s*:[^;}]*?)\s+in\s+(oklab|oklch|lab|lch|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020)\b/gi,
                '$1',
              )
              .replace(
                /\b((?:repeating-)?(?:linear|radial|conic)-gradient\([^;}]*?)\s+in\s+(oklab|oklch|lab|lch|srgb-linear|display-p3|a98-rgb|prophoto-rgb|rec2020)\b/gi,
                '$1',
              );
            try {
              const transformed = lightningTransform({
                filename: fileName,
                code: Buffer.from(stripped),
                targets: { chrome: 87 << 16 },
                minify: true,
              });
              chunk.source = Buffer.from(transformed.code).toString('utf-8');
            } catch {
              chunk.source = stripped;
            }
          }
        },
      },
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

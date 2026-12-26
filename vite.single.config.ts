import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Ensures dist-single/index.html is 100% self-contained with ZERO external network
 * requests when opened directly via file:// or an isolated preview frame.
 */
function singleFileHtmlSanitizer(): Plugin {
  return {
    name: 'singlefile-html-sanitizer',
    enforce: 'post',
    transformIndexHtml(html) {
      return html.replace(/<link\b[^>]*>\s*/gi, (tag) => {
        if (/\brel=["'](?:manifest|apple-touch-icon|preconnect|dns-prefetch)["']/i.test(tag)) {
          return '';
        }
        if (/\brel=["'](?:shortcut\s+)?icon["']/i.test(tag) && !/\bhref=["']data:/i.test(tag)) {
          return '';
        }
        return tag;
      });
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        for (const [fileName, chunk] of Object.entries(bundle)) {
          if (fileName.endsWith('.html') && chunk.type === 'asset' && typeof chunk.source === 'string') {
            let html = chunk.source;

            // Normalize attributes copied from external tags onto inlined tags
            html = html.replace(/<style\b([^>]*)>/gi, (match, attrs: string) =>
              /\brel=["']stylesheet["']/i.test(attrs) ? '<style>' : match,
            );
            html = html.replace(/<script\b([^>]*)>/gi, (match, attrs: string) =>
              /\btype=["']module["']/i.test(attrs) && /\bcrossorigin\b/i.test(attrs) && !/\bsrc=/i.test(attrs)
                ? '<script type="module">'
                : match,
            );

            // Build-time zero-external-asset invariant guards
            if (/<script\b[^>]*\bsrc=/i.test(html)) {
              this.error(`[singlefile] External <script src> remained in ${fileName}`);
            }
            if (/<link\b[^>]*\brel=["'](?:stylesheet|manifest|modulepreload)["']/i.test(html)) {
              this.error(`[singlefile] External <link> (stylesheet/manifest/modulepreload) remained in ${fileName}`);
            }
            if (/https?:\/\/(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com)/i.test(html)) {
              this.error(`[singlefile] External CDN URL detected in ${fileName}`);
            }

            chunk.source = html;
          }
        }
      },
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile({ removeViteModuleLoader: true }),
    singleFileHtmlSanitizer(),
  ],
  publicDir: false,
  build: {
    outDir: 'dist-single',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    modulePreload: false,
    cssMinify: true,
  },
});

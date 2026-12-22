import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
            '@litostudio/templates': path.resolve(__dirname, '../../packages/templates/src/index.ts'),
            '@litostudio/template-system': path.resolve(__dirname, '../../packages/template-system/src/index.ts'),
            // section-schema's package.json now points main/exports at ./dist (so
            // apps/backend can consume it via NodeNext resolution — 2026-07
            // architecture standardization). This alias keeps the CMS resolving
            // straight to source as it already did before that change, with no
            // dependency on dist/ being built.
            '@litostudio/section-schema': path.resolve(__dirname, '../../packages/section-schema/src/index.ts'),
            // Shared CMS UI package (design tokens, components, Gutenberg editor,
            // services/stores/hooks) — consumed as raw TS source, same convention
            // as the aliases above. Mirrors apps/cms-superadmin's existing alias.
            '@litostudio/ui-cms': path.resolve(__dirname, '../../packages/ui-cms/src/index.ts'),
            '@litostudio/scanner-core': path.resolve(__dirname, '../../packages/scanner-core/src/index.ts'),
        },
    },
    server: {
        port: 3002,
        proxy: {
            '/api': {
                // Dev-only proxy target — hardcoded on purpose (2026-09-09 login-bug fix).
                // This used to read process.env.VITE_API_URL, which meant ANY VITE_API_URL
                // exported in the dev's shell (a leftover from another project, a global
                // profile export, anything) would silently redirect every /api/* request
                // here to the wrong backend -- this is exactly how a stray shell env var
                // pointed this proxy at an unrelated app on :8080 and made CMS sign-in
                // return that app's 404 page instead of a real auth response. This proxy
                // block only ever runs under `vite dev` (never in production builds, which
                // don't use Vite's dev server at all), so there is no legitimate case for
                // overriding it via env -- hardcoding it removes that failure mode entirely.
                target: 'http://localhost:3001',
                changeOrigin: true,
                ws: true, // the realtime socket at /api/v1/realtime
            },
        },
    },
    build: {
        chunkSizeWarningLimit: 1500,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (!id.includes('node_modules')) {
                        return;
                    }
                    if (id.includes('@ckeditor/')) {
                        return 'editor-vendor';
                    }
                    if (id.includes('react-hook-form') ||
                        id.includes('@hookform/') ||
                        id.includes('/zod/')) {
                        return 'form-vendor';
                    }
                    return 'vendor';
                },
            },
        },
    },
});

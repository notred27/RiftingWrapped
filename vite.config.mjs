import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// heatmap.js 2.0.5 assigns to the read-only ImageData.data. That was a silent
// no-op in webpack's sloppy-mode CommonJS but throws once Vite bundles it as
// strict ESM. The buffer was already edited in place, so dropping it is safe.
const fixHeatmap = {
    name: 'fix-heatmap-js',
    transform(code, id) {
        if (/heatmap\.js[\\/]build[\\/]heatmap\.js$/.test(id)) return code.replace('img.data = imgData;', '');
    },
};

export default defineConfig({
    plugins: [react(), fixHeatmap],
    optimizeDeps: { rolldownOptions: { plugins: [fixHeatmap] } }, // dev pre-bundling
    // Keeps the CRA-era names, so Amplify's REACT_APP_API_ENDPOINT and the
    // prebuild's REACT_APP_USER_COUNT work unchanged.
    envPrefix: 'REACT_APP_',
    server: { port: Number(process.env.PORT) || 3000 },
    // Amplify's artifact dir and scripts/prerender.mjs both read build/.
    // Fonts stay as files: Vite would inline the smallest as data: URIs, which
    // the Content-Security-Policy in customHttp.yml (font-src 'self') blocks.
    build: { outDir: 'build', assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
    test: { include: ['src/**/*.test.{js,jsx,ts,tsx}'], environment: 'jsdom', globals: true, setupFiles: 'src/setupTests.js' },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// heatmap.js assigns to the read-only ImageData.data, which throws in strict ESM.
// The buffer is already edited in place, so the line can go.
const fixHeatmap = {
    name: 'fix-heatmap-js',
    transform(code, id) {
        if (/heatmap\.js[\\/]build[\\/]heatmap\.js$/.test(id)) return code.replace('img.data = imgData;', '');
    },
};

export default defineConfig({
    plugins: [react(), fixHeatmap],
    optimizeDeps: { rolldownOptions: { plugins: [fixHeatmap] } }, // dev
    // The CRA-era prefix, still used by Amplify's variables and the prebuild.
    envPrefix: 'REACT_APP_',
    server: { port: Number(process.env.PORT) || 3000 },
    // Amplify and scripts/prerender.mjs read build/. Fonts stay as files: the
    // Content-Security-Policy in customHttp.yml blocks data: URIs.
    build: { outDir: 'build', assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
    test: { include: ['src/**/*.test.{js,jsx,ts,tsx}'], environment: 'jsdom', globals: true, setupFiles: 'src/setupTests.js' },
});

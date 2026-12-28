import path from 'path';
import { defineConfig, normalizePath } from 'vite';
import { ViteEjsPlugin } from 'vite-plugin-ejs';

import { version } from '../package.json';
import { createReactPlugin } from './vite/vite.react-plugin';

const rootDir = path.resolve(__dirname, '..');

export default defineConfig({
    build: {
        cssMinify: 'esbuild',
        emptyOutDir: true,
        minify: 'esbuild',
        outDir: path.resolve(rootDir, './out/remote'),
        rollupOptions: {
            input: {
                favicon: normalizePath(path.resolve(rootDir, './assets/icons/favicon.ico')),
                index: normalizePath(path.resolve(rootDir, './src/remote/index.html')),
                manifest: normalizePath(path.resolve(rootDir, './src/remote/manifest.json')),
                remote: normalizePath(path.resolve(rootDir, './src/remote/index.tsx')),
                worker: normalizePath(path.resolve(rootDir, './src/remote/service-worker.ts')),
            },
            output: {
                assetFileNames: '[name].[ext]',
                chunkFileNames: '[name].js',
                entryFileNames: '[name].js',
            },
        },
        sourcemap: false,
    },
    css: {
        modules: {
            generateScopedName: 'fs-[name]-[local]',
            localsConvention: 'camelCase',
        },
    },
    plugins: [
        createReactPlugin(),
        ViteEjsPlugin({
            prod: process.env.NODE_ENV === 'production',
            root: normalizePath(path.resolve(rootDir, './src/remote')),
            version,
        }),
    ],
    resolve: {
        alias: {
            '/@/i18n': path.resolve(rootDir, './src/i18n'),
            '/@/remote': path.resolve(rootDir, './src/remote'),
            '/@/renderer': path.resolve(rootDir, './src/renderer'),
            '/@/shared': path.resolve(rootDir, './src/shared'),
        },
    },
    root: path.resolve(rootDir, './src/remote'),
});

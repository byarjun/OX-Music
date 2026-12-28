import path from 'path';
import { defineConfig, normalizePath } from 'vite';
import { ViteEjsPlugin } from 'vite-plugin-ejs';
import { VitePWA } from 'vite-plugin-pwa';

import { kuromojiDictionaryPlugin } from './vite/vite.kuromoji-plugin';
import { createReactPlugin } from './vite/vite.react-plugin';

const rootDir = path.resolve(__dirname, '..');

export default defineConfig({
    base: './',

    build: {
        emptyOutDir: true,
        outDir: path.resolve(rootDir, './out/web'),
        rollupOptions: {
            input: {
                '32x32': normalizePath(path.resolve(rootDir, './assets/icons/32x32.png')),
                '64x64': normalizePath(path.resolve(rootDir, './assets/icons/64x64.png')),
                '128x128': normalizePath(path.resolve(rootDir, './assets/icons/128x128.png')),
                '256x256': normalizePath(path.resolve(rootDir, './assets/icons/256x256.png')),
                '512x512': normalizePath(path.resolve(rootDir, './assets/icons/512x512.png')),
                '1024x1024': normalizePath(path.resolve(rootDir, './assets/icons/1024x1024.png')),
                favicon: normalizePath(path.resolve(rootDir, './assets/icons/favicon.ico')),
                index: normalizePath(path.resolve(rootDir, './src/renderer/index.html')),
            },
            output: {
                assetFileNames: (assetInfo) => {
                    const stableNames = [
                        '32x32.png',
                        '64x64.png',
                        '128x128.png',
                        '256x256.png',
                        '512x512.png',
                        '1024x1024.png',
                        'favicon.ico',
                    ];

                    if (assetInfo.names.length === 1 && stableNames.includes(assetInfo.names[0])) {
                        return 'assets/[name][extname]';
                    }

                    return 'assets/[name]-[hash][extname]';
                },
                sourcemapExcludeSources: false,
            },
        },
        sourcemap: true,
    },

    css: {
        modules: {
            generateScopedName: 'fs-[name]-[local]',
            localsConvention: 'camelCase',
        },
    },

    optimizeDeps: {
        exclude: ['@tanstack/react-query-persist-client', 'idb-keyval'],
        include: [
            '@atlaskit/pragmatic-drag-and-drop/combine',
            '@atlaskit/pragmatic-drag-and-drop/element/adapter',
            '@atlaskit/pragmatic-drag-and-drop/element/disable-native-drag-preview',
            '@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview',
            '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge',
            '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element',
        ],
    },

    plugins: [
        createReactPlugin(),
        kuromojiDictionaryPlugin(),
        ViteEjsPlugin({
            root: normalizePath(path.resolve(rootDir, './src/renderer')),
            web: true,
        }),
        VitePWA({
            devOptions: {
                // The PWA will not be shown during development
                enabled: false,
            },
            filename: 'assets/sw.js',
            injectRegister: 'inline',
            manifest: {
                background_color: '#000100',
                display: 'standalone',
                icons: [
                    {
                        sizes: '32x32',
                        src: '32x32.png',
                        type: 'image/png',
                    },
                    {
                        sizes: '64x64',
                        src: '64x64.png',
                        type: 'image/png',
                    },
                    {
                        sizes: '128x128',
                        src: '128x128.png',
                        type: 'image/png',
                    },
                    {
                        sizes: '256x256',
                        src: '256x256.png',
                        type: 'image/png',
                    },
                    {
                        purpose: 'any',
                        sizes: '512x512',
                        src: '512x512.png',
                        type: 'image/png',
                    },
                    {
                        sizes: '1024x1024',
                        src: '1024x1024.png',
                        type: 'image/png',
                    },
                ],
                name: 'OX Music',
                orientation: 'portrait',
                short_name: 'OX Music',
                start_url: '/',
                theme_color: '#E7E7E7',
            },
            manifestFilename: 'assets/manifest.webmanifest',
            outDir: path.resolve(rootDir, './out/web/'),
            registerType: 'autoUpdate',
            scope: '/assets/',
            workbox: {
                cleanupOutdatedCaches: true,
                clientsClaim: true,
                globIgnores: ['**/kuromoji/**'],
                maximumFileSizeToCacheInBytes: 1000000 * 10,
                skipWaiting: true,
            },
        }),
    ],

    preview: {
        allowedHosts: true,
        host: '0.0.0.0',
        port: 4173,
        proxy: {
            '^/api/(lyrics|stream|health|search|home|explore|charts|song|album|artist|artist-items|playlist|next)':
                {
                    changeOrigin: true,
                    target: 'http://127.0.0.1:5000',
                },
        },
    },

    resolve: {
        alias: {
            '/@/i18n': path.resolve(rootDir, './src/i18n'),
            '/@/lyrics-conversion-api': path.resolve(
                rootDir,
                './src/main/features/core/lyrics/furigana.ts',
            ),
            '/@/remote': path.resolve(rootDir, './src/remote'),
            '/@/renderer': path.resolve(rootDir, './src/renderer'),
            '/@/shared': path.resolve(rootDir, './src/shared'),
            path: path.resolve(rootDir, './src/renderer/shims/path.ts'),
        },
    },

    root: path.resolve(rootDir, './src/renderer'),

    server: {
        allowedHosts: true,
        cors: true,
        host: '0.0.0.0',
        port: 5174,
        proxy: {
            '^/api/(lyrics|stream|health|search|home|explore|charts|song|album|artist|artist-items|playlist|next)':
                {
                    changeOrigin: true,
                    target: 'http://127.0.0.1:5000',
                },
        },
    },
});

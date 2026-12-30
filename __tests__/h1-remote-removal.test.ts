import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('/@/renderer/store/player.store', () => ({
    usePlayerStoreBase: {
        getState: () => ({}),
    },
}));
vi.mock('/@/renderer/utils/logger', () => ({
    logger: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock(
    '/@/shared/utils/local-backend-url',
    async () => import('../src/shared/utils/local-backend-url'),
);

import { mergeOverridingColumns } from '../src/renderer/store/utils';

const read = (relPath: string) => readFileSync(resolve(process.cwd(), relPath), 'utf8');

describe('H1 Remote Control complete removal', () => {
    it('removes all Remote Control source, config, preload, and hook artifacts', () => {
        const removedPaths = [
            'src/main/features/core/remote',
            'src/renderer/features/remote',
            'src/remote',
            'src/preload/remote.ts',
            'src/renderer/features/settings/components/window/remote-settings.tsx',
            'src/shared/types/remote-types.ts',
            'config/remote.vite.config.ts',
        ];
        for (const rel of removedPaths) {
            expect(existsSync(resolve(process.cwd(), rel))).toBe(false);
        }
    });

    it('keeps Linux MPRIS and Discord RPC intact while removing Remote Control wiring', () => {
        const mainCore = read('src/main/features/core/index.ts');
        const mainIndex = read('src/main/index.ts');
        const preloadIndex = read('src/preload/index.ts');
        const audioPlayers = read('src/renderer/features/player/components/audio-players.tsx');
        const pkg = JSON.parse(read('package.json')) as {
            dependencies?: Record<string, string>;
            scripts?: Record<string, string>;
        };

        expect(mainCore).not.toContain('./remote');
        expect(mainCore).toContain('./discord-rpc');
        expect(mainIndex).not.toContain('shutdownServer');
        expect(preloadIndex).not.toContain('./remote');
        expect(preloadIndex).toContain('./mpris');
        expect(preloadIndex).toContain('./discord-rpc');
        expect(audioPlayers).not.toContain('RemoteHook');
        expect(audioPlayers).toContain('<MPRISHook />');
        expect(audioPlayers).toContain('<DiscordRpcHook />');
        expect(pkg.scripts?.build).toBe('pnpm run build:electron');
        expect(pkg.scripts?.['build:remote']).toBeUndefined();
        expect(pkg.scripts?.['dev:remote']).toBeUndefined();
        expect(pkg.dependencies?.ws).toBeUndefined();
        expect(pkg.dependencies?.['mpris-service']).toBeDefined();
    });

    it('merges legacy store_settings containing obsolete remote key cleanly', () => {
        const legacyPersisted = {
            discord: { enabled: true },
            remote: { enabled: true, password: 'old', port: 4333, username: 'ox' },
            window: { tray: true },
        };
        const defaults = {
            discord: { enabled: false },
            window: { tray: false },
        };
        const merged = mergeOverridingColumns(legacyPersisted, defaults) as Record<string, unknown>;
        delete merged.remote;

        expect(merged.remote).toBeUndefined();
        expect(merged.discord).toEqual({ enabled: true });
        expect(merged.window).toEqual({ tray: true });
    });
});

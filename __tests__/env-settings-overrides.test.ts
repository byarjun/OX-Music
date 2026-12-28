import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('/@/renderer/utils/sanitize', () => ({
    sanitizeCss: (css: string) => css,
}));

vi.mock('/@/shared/utils/image-hash', () => ({
    IMAGE_PLACEHOLDER_PRIORITIES: ['thumbhash', 'blurhash', 'dominantColor', 'off'],
}));

import { getEnvSettingsOverrides } from '../src/renderer/store/env-settings-overrides';

const ROOT = process.cwd();

function extractKeys(content: string, prefix: 'FS' | 'OX'): Set<string> {
    const regex = new RegExp(`\\b${prefix}_[A-Z0-9_]+`, 'g');
    return new Set(content.match(regex) || []);
}

function setMockWindow(values: Record<string, unknown>) {
    (globalThis as Record<string, unknown>).window = { ...values };
}

describe('Phase 3B: OX_* and legacy FS_* environment overrides', () => {
    afterEach(() => {
        delete (globalThis as Record<string, unknown>).window;
    });

    it('keeps all 100 OX_* and FS_* keys synced across code, types, and docs', () => {
        const source = readFileSync(
            join(ROOT, 'src/renderer/store/env-settings-overrides.ts'),
            'utf8',
        );
        const globalDts = readFileSync(join(ROOT, 'src/renderer/global.d.ts'), 'utf8');
        const docs = readFileSync(join(ROOT, 'docs/ENV_SETTINGS.md'), 'utf8');

        const specFsKeys = extractKeys(source, 'FS');
        const expectedOxKeys = new Set([...specFsKeys].map((key) => key.replace(/^FS_/, 'OX_')));

        expect(specFsKeys.size).toBe(100);
        expect(extractKeys(globalDts, 'FS')).toEqual(specFsKeys);
        expect(extractKeys(globalDts, 'OX')).toEqual(expectedOxKeys);
        expect(extractKeys(docs, 'FS')).toEqual(specFsKeys);
        expect(extractKeys(docs, 'OX')).toEqual(expectedOxKeys);
    });

    it('prefers OX_* over FS_* and falls back on unset, empty, placeholder, or invalid values', () => {
        setMockWindow({
            FS_FONT_SYSTEM: 'Ubuntu',
            FS_GENERAL_LANGUAGE: 'fr',
            FS_GENERAL_PATH_REPLACE: '/legacy-music',
            FS_GENERAL_SHOW_FAVORITES: 'false',
            FS_GENERAL_SHOW_QUEUE_IN_SIDEBAR: 'false',
            FS_GENERAL_THEME: 'dracula',
            FS_LYRICS_PADDING_LEFT: '10',
            OX_FONT_SYSTEM: '',
            OX_GENERAL_LANGUAGE: '${OX_GENERAL_LANGUAGE}',
            OX_GENERAL_PATH_REPLACE: '',
            OX_GENERAL_SHOW_FAVORITES: 'true',
            OX_GENERAL_SHOW_QUEUE_IN_SIDEBAR: 'not-a-bool',
            OX_GENERAL_THEME: 'nord',
            OX_LYRICS_PADDING_LEFT: '25',
        });

        const overrides = getEnvSettingsOverrides();

        expect(overrides.general?.theme).toBe('nord');
        expect(overrides.general?.showFavorites).toBe(true);
        expect(overrides.general?.language).toBe('fr');
        expect(overrides.general?.pathReplace).toBe('/legacy-music');
        expect(overrides.general?.showQueueInSidebar).toBe(false);
        expect(overrides.font?.system).toBe('Ubuntu');
        expect(overrides.lyricsDisplay?.default?.paddingLeft).toBe(20);
    });

    it('ignores unsubstituted placeholders and preserves empty FS_FONT_SYSTEM null behavior', () => {
        setMockWindow({
            FS_FONT_SYSTEM: '',
            FS_GENERAL_THEME: '${FS_GENERAL_THEME}',
            OX_GENERAL_THEME: '${OX_GENERAL_THEME}',
        });

        const overrides = getEnvSettingsOverrides();

        expect(overrides.general?.theme).toBeUndefined();
        expect(overrides.font?.system).toBeNull();
    });

    it('accepts ox-music for discord.displayType', () => {
        setMockWindow({
            OX_DISCORD_DISPLAY_TYPE: 'ox-music',
        });
        expect(getEnvSettingsOverrides().discord?.displayType).toBe('ox-music');
    });
});

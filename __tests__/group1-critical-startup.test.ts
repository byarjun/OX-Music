import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('/@/renderer/assets/avatars/avatar-01.png', () => ({ default: 'avatar-01.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-02.png', () => ({ default: 'avatar-02.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-03.png', () => ({ default: 'avatar-03.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-04.png', () => ({ default: 'avatar-04.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-05.png', () => ({ default: 'avatar-05.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-06.png', () => ({ default: 'avatar-06.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-07.png', () => ({ default: 'avatar-07.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-08.png', () => ({ default: 'avatar-08.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-09.png', () => ({ default: 'avatar-09.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-10.png', () => ({ default: 'avatar-10.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-11.png', () => ({ default: 'avatar-11.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-12.png', () => ({ default: 'avatar-12.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-13.png', () => ({ default: 'avatar-13.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-14.png', () => ({ default: 'avatar-14.png' }));
vi.mock('/@/renderer/assets/avatars/avatar-15.png', () => ({ default: 'avatar-15.png' }));
vi.mock('/@/shared/types/domain-types', () => ({
    AlbumListSort: { ALPHABETICAL: 'alphabetical', NAME: 'name' },
    SongListSort: { NAME: 'name' },
    SortOrder: { ASC: 'asc', DESC: 'desc' },
}));
vi.mock('/@/shared/types/types', () => ({
    Platform: { LINUX: 'linux', MACOS: 'macos', WINDOWS: 'windows' },
}));

import { type AppSlice, mergeAppState, migrateAppState } from '../src/renderer/store/app.store';
import {
    type FullScreenPlayerSlice,
    mergeFullScreenPlayerState,
    migrateFullScreenPlayerState,
} from '../src/renderer/store/full-screen-player.store';
import {
    DEFAULT_DISPLAY_NAME,
    getProfileInitials,
    mergeProfileState,
    type ProfileState,
} from '../src/renderer/store/profile.store';
import {
    ConsoleLogger,
    safeGetStorageItem,
    safeRemoveStorageItem,
    safeSetStorageItem,
} from '../src/renderer/utils/logger';

describe('Group 1 critical startup and mobile onboarding fixes', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('handles blocked localStorage without crashing ConsoleLogger or storage helpers', () => {
        const throwingStorage = {
            getItem: () => {
                throw new Error('SecurityError');
            },
            removeItem: () => {
                throw new Error('SecurityError');
            },
            setItem: () => {
                throw new Error('SecurityError');
            },
        };
        vi.stubGlobal('localStorage', throwingStorage);

        expect(safeGetStorageItem('log_level')).toBeNull();
        expect(() => safeSetStorageItem('log_level', 'info')).not.toThrow();
        expect(() => safeRemoveStorageItem('log_level')).not.toThrow();
        expect(() => new ConsoleLogger()).not.toThrow();
    });

    it('falls back safely on corrupt profile store values', () => {
        const base = {
            actions: {} as ProfileState['actions'],
            avatarPackId: 'pack-01',
            avatarPreset: 'crimson',
            avatarSource: 'initials',
            customAvatarDataUrl: null,
            displayName: DEFAULT_DISPLAY_NAME,
        } satisfies ProfileState;

        expect(getProfileInitials(null)).toBe('M');
        expect(getProfileInitials(42)).toBe('M');
        expect(getProfileInitials('  Arjun')).toBe('A');

        const merged = mergeProfileState(
            {
                avatarPackId: 'invalid-pack',
                avatarPreset: 'invalid-preset',
                avatarSource: 'invalid-source',
                customAvatarDataUrl: 123,
                displayName: null,
            },
            base,
        );
        expect(merged.displayName).toBe(DEFAULT_DISPLAY_NAME);
        expect(merged.avatarPackId).toBe('pack-01');
        expect(merged.avatarPreset).toBe('crimson');
        expect(merged.avatarSource).toBe('initials');
        expect(merged.customAvatarDataUrl).toBeNull();

        const valid = mergeProfileState(
            {
                avatarPackId: 'pack-03',
                avatarPreset: 'ocean',
                avatarSource: 'pack',
                customAvatarDataUrl: 'data:image/png;base64,abc',
                displayName: '  ' + 'A'.repeat(60),
            },
            base,
        );
        expect(valid.displayName).toHaveLength(40);
        expect(valid.avatarPackId).toBe('pack-03');
        expect(valid.avatarPreset).toBe('ocean');
        expect(valid.avatarSource).toBe('pack');
        expect(valid.customAvatarDataUrl).toBe('data:image/png;base64,abc');
    });

    it('falls back safely on corrupt app and fullscreen player persisted payloads', () => {
        const baseApp = {
            sidebar: {
                collapsed: true,
                expanded: [],
                image: false,
                leftWidth: '80px',
                rightExpanded: true,
                rightHeight: '320px',
                rightWidth: '600px',
            },
        } as AppSlice;

        expect(mergeAppState({ sidebar: null }, baseApp).sidebar.collapsed).toBe(true);
        expect(mergeAppState({ sidebar: 'corrupt' }, baseApp).sidebar.leftWidth).toBe('80px');
        expect(mergeAppState(null, baseApp).sidebar.rightHeight).toBe('320px');

        expect(migrateAppState(null, 4)).toEqual({});
        expect(migrateAppState('bad', 4)).toEqual({});
        expect(migrateAppState({ sidebar: null }, 4).sidebar.rightHeight).toBe('320px');
        expect(migrateAppState({ sidebar: { rightHeight: '480px' } }, 4).sidebar.rightHeight).toBe(
            '480px',
        );

        const baseFs = {
            coverArtSize: 75,
        } as FullScreenPlayerSlice;

        expect(mergeFullScreenPlayerState(null, baseFs).coverArtSize).toBe(75);
        expect(migrateFullScreenPlayerState(null, 4)).toEqual({});
        expect(migrateFullScreenPlayerState('bad', 4)).toEqual({});
        expect(migrateFullScreenPlayerState({ coverArtSize: 'large' }, 4)).toEqual({
            coverArtSize: 100,
        });
        expect(migrateFullScreenPlayerState({ coverArtSize: 'unknown' }, 4)).toEqual({
            coverArtSize: 75,
        });
    });

    it('mounts OnboardingHost outside hidden #mobile-layout shell for mobile web first launch', () => {
        const source = readFileSync(
            resolve(process.cwd(), 'src/renderer/layouts/mobile-layout/mobile-layout.tsx'),
            'utf8',
        );
        const css = readFileSync(
            resolve(process.cwd(), 'src/renderer/layouts/mobile-layout/mobile-layout.module.css'),
            'utf8',
        );

        expect(source).toContain('useAwaitingOnboarding()');
        expect(source).toContain('[styles.onboardingHidden]: hideAppForOnboarding');
        expect(source).toContain('{!shell && <OnboardingHost />}');
        const layoutCloseIdx = source.indexOf('</main>');
        const onboardingIdx = source.indexOf('{!shell && <OnboardingHost />}');
        expect(onboardingIdx).toBeGreaterThan(layoutCloseIdx);
        expect(css).toContain('.onboarding-hidden');
    });
});

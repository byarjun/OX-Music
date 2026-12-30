import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
    axiosPostMock,
    getLyricsV2Mock,
    getPrefsV2Mock,
    mockOrchSetOffsetMs,
    mockSettingsState,
    queryClientCache,
} = vi.hoisted(() => ({
    axiosPostMock: vi.fn(),
    getLyricsV2Mock: vi.fn(),
    getPrefsV2Mock: vi.fn(),
    mockOrchSetOffsetMs: vi.fn(),
    mockSettingsState: {
        fetch: true,
        preferLocalLyrics: false,
    },
    queryClientCache: new Map<string, unknown>(),
}));

vi.mock('is-electron', () => ({
    default: () => true,
}));
vi.mock('axios', () => ({
    default: {
        get: vi.fn(),
        interceptors: {
            request: { eject: vi.fn(), use: vi.fn(() => 0) },
            response: { eject: vi.fn(), use: vi.fn(() => 0) },
        },
        isCancel: () => false,
        post: axiosPostMock,
    },
}));
vi.mock(
    '/@/shared/api/jellyfin/jellyfin-types',
    async () => import('../src/shared/api/jellyfin/jellyfin-types'),
);
vi.mock(
    '/@/shared/api/navidrome/navidrome-types',
    async () => import('../src/shared/api/navidrome/navidrome-types'),
);
vi.mock('/@/shared/types/domain-types', async () => import('../src/shared/types/domain-types'));
vi.mock('/@/shared/types/features-types', async () => import('../src/shared/types/features-types'));
vi.mock('/@/shared/types/types', async () => import('../src/shared/types/types'));
vi.mock(
    '/@/shared/utils/local-backend-url',
    async () => import('../src/shared/utils/local-backend-url'),
);
vi.mock(
    '/@/shared/utils/youtube-video-id',
    async () => import('../src/shared/utils/youtube-video-id'),
);
vi.mock('/@/renderer/utils/logger', () => ({
    logger: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock('/@/renderer/lib/zustand', async () => import('../src/renderer/lib/zustand'));
vi.mock('/@/renderer/events/events', async () => import('../src/renderer/events/events'));
vi.mock(
    '/@/renderer/events/event-emitter',
    async () => import('../src/renderer/events/event-emitter'),
);
vi.mock(
    '/@/renderer/api/catalog/catalog-data-adapter',
    async () => import('../src/renderer/api/catalog/catalog-data-adapter'),
);
vi.mock(
    '/@/renderer/features/lyrics/api/lyrics-utils',
    async () => import('../src/renderer/features/lyrics/api/lyrics-utils'),
);
vi.mock('/@/renderer/store/access.store', () => ({
    isAccessDisabledNow: () => false,
    useAccessDisabled: () => false,
    useAccessStore: {
        getState: () => ({ disabled: false, publicHandle: null, setAccessState: vi.fn() }),
    },
    useAnalyticsPublicHandle: () => null,
}));
vi.mock('/@/renderer/store/network.store', () => ({
    isLocalSongId: (id?: null | string) => Boolean(id?.startsWith('local_')),
    isOfflineNow: () => false,
    markUpstreamFailure: vi.fn(),
    markUpstreamSuccess: vi.fn(),
    useIsOnline: () => true,
}));
vi.mock('/@/renderer/api', () => ({
    api: {
        controller: {
            getLyrics: vi.fn(async () => null),
            getStructuredLyrics: vi.fn(async () => null),
        },
    },
}));
vi.mock('/@/renderer/api/query-keys', async () => import('../src/renderer/api/query-keys'));
vi.mock('/@/renderer/lib/react-query', () => ({
    queryClient: {
        getQueryData: (key: unknown) => queryClientCache.get(JSON.stringify(key)),
        setQueryData: (key: unknown, updater: unknown) => {
            const k = JSON.stringify(key);
            const prev = queryClientCache.get(k);
            const next = typeof updater === 'function' ? updater(prev) : updater;
            queryClientCache.set(k, next);
            return next;
        },
    },
}));
vi.mock('/@/renderer/store', () => ({
    getServerById: () => undefined,
    useSettingsStore: {
        getState: () => ({
            lyrics: mockSettingsState,
        }),
    },
}));
vi.mock('/@/shared/api/utils', () => ({
    hasFeature: () => false,
}));
vi.mock('../src/main/backend/services/lyrics-v2/shared-engine', () => ({
    formatLyricsStatePayload: (s: unknown) => s,
    getDefaultLyricsDbPath: () => ':memory:',
    getSharedOrchestrator: () => ({
        setOffsetMs: mockOrchSetOffsetMs,
    }),
}));

vi.hoisted(() => {
    (globalThis as Record<string, unknown>).window = {
        addEventListener: vi.fn(),
        api: {
            lyrics: {
                getLyricsV2: getLyricsV2Mock,
                getPrefsV2: getPrefsV2Mock,
                onLyricsUpgradedV2: () => () => {},
            },
            utils: {
                getBackendToken: () => 'tok-test',
            },
        },
        dispatchEvent: vi.fn(),
        location: {
            host: '127.0.0.1:5000',
            href: 'http://127.0.0.1:5000/',
            origin: 'http://127.0.0.1:5000',
        },
        removeEventListener: vi.fn(),
    };
});

import { LyricsController } from '../src/main/backend/controllers/lyrics.controller';
import { LyricsCache } from '../src/main/backend/services/lyrics-v2/cache';
import { saveOxLyricsOffset } from '../src/renderer/api/catalog/catalog-controller';
import { mapOxLyricsToStructuredLyrics } from '../src/renderer/api/catalog/catalog-data-adapter';
import {
    getDisplayOffset,
    lyricsQueries,
    v2PayloadToMetadata,
} from '../src/renderer/features/lyrics/api/lyrics-api';
import { QueueSong } from '../src/shared/types/domain-types';
import {
    MAX_LYRICS_OFFSET_MS,
    MIN_LYRICS_OFFSET_MS,
    normalizeLyricsOffsetMs,
    toSafeLyricsOffsetMs,
} from '../src/shared/utils/lyrics-offset';

function makeSong(id: string, name: string, lyrics: null | string = null): QueueSong {
    return {
        _serverId: 'ox',
        _uniqueId: `u_${id}`,
        album: 'Album',
        artistName: 'Artist',
        artists: [{ id: 'a1', name: 'Artist' }],
        duration: 180_000,
        id,
        lyrics,
        name,
    } as unknown as QueueSong;
}

describe('H6 lyrics offset validation, track-switch loading, and web sync', () => {
    let tempDir = '';

    beforeEach(() => {
        tempDir = mkdtempSync(path.join(tmpdir(), 'ox-h6-offset-'));
        axiosPostMock.mockReset();
        axiosPostMock.mockResolvedValue({ data: { ok: true } });
        getLyricsV2Mock.mockReset();
        getPrefsV2Mock.mockReset();
        mockOrchSetOffsetMs.mockReset();
        queryClientCache.clear();
        mockSettingsState.fetch = true;
        mockSettingsState.preferLocalLyrics = false;
    });

    afterEach(() => {
        if (tempDir) {
            rmSync(tempDir, { force: true, recursive: true });
        }
    });

    it('rejects NaN, Infinity, blank, and non-numeric offset values across helpers, cache, and controller', async () => {
        expect(normalizeLyricsOffsetMs(Number.NaN)).toBeNull();
        expect(normalizeLyricsOffsetMs(Number.POSITIVE_INFINITY)).toBeNull();
        expect(normalizeLyricsOffsetMs(Number.NEGATIVE_INFINITY)).toBeNull();
        expect(normalizeLyricsOffsetMs('')).toBeNull();
        expect(normalizeLyricsOffsetMs('   ')).toBeNull();
        expect(normalizeLyricsOffsetMs('abc')).toBeNull();
        expect(normalizeLyricsOffsetMs(undefined)).toBeNull();
        expect(normalizeLyricsOffsetMs(null)).toBeNull();
        expect(normalizeLyricsOffsetMs(-0)).toBe(0);
        expect(normalizeLyricsOffsetMs(124.6)).toBe(125);
        expect(normalizeLyricsOffsetMs(' -250 ')).toBe(-250);
        expect(normalizeLyricsOffsetMs(MAX_LYRICS_OFFSET_MS + 5000)).toBe(MAX_LYRICS_OFFSET_MS);
        expect(normalizeLyricsOffsetMs(MIN_LYRICS_OFFSET_MS - 5000)).toBe(MIN_LYRICS_OFFSET_MS);
        expect(toSafeLyricsOffsetMs(Number.NaN, Number.POSITIVE_INFINITY)).toBe(0);

        // SQLite LyricsCache ignores invalid offset writes without clobbering existing saved value
        const cache = new LyricsCache(path.join(tempDir, 'lyrics.sqlite'));
        try {
            cache.setOffsetMs('track:a', 200);
            expect(cache.getPrefs('track:a').offsetMs).toBe(200);
            cache.setOffsetMs('track:a', Number.NaN);
            cache.setOffsetMs('track:a', Number.POSITIVE_INFINITY);
            cache.setOffsetMs('track:a', 'not-a-number' as unknown as number);
            expect(cache.getPrefs('track:a').offsetMs).toBe(200);
        } finally {
            cache.close();
        }

        // Controller rejects invalid payloads with 400 and persists normalized valid offsets
        const resBad = {
            json: vi.fn(),
            status: vi.fn().mockReturnThis(),
        };
        await LyricsController.setOffset(
            { body: { offsetMs: Number.NaN, trackKey: 'track:a' } } as any,
            resBad as any,
        );
        expect(resBad.status).toHaveBeenCalledWith(400);
        expect(mockOrchSetOffsetMs).not.toHaveBeenCalled();

        await LyricsController.setOffset(
            { body: { offsetMs: 150, trackKey: '   ' } } as any,
            resBad as any,
        );
        expect(resBad.status).toHaveBeenCalledTimes(2);
        expect(mockOrchSetOffsetMs).not.toHaveBeenCalled();

        const resOk = {
            json: vi.fn(),
            status: vi.fn().mockReturnThis(),
        };
        await LyricsController.setOffset(
            { body: { offsetMs: 249.7, trackKey: 'track:a' } } as any,
            resOk as any,
        );
        expect(mockOrchSetOffsetMs).toHaveBeenCalledWith('track:a', 250);
        expect(resOk.status).toHaveBeenCalledWith(200);
        expect(resOk.json).toHaveBeenCalledWith({ offsetMs: 250, ok: true });

        // Renderer display & payload normalization ignore NaN/Infinity
        expect(
            getDisplayOffset(
                { offsetMs: Number.NaN } as any,
                Number.POSITIVE_INFINITY,
                0,
                [{ offsetMs: -150 } as any],
                Number.NaN,
            ),
        ).toBe(-150);
        expect(getDisplayOffset(null, Number.NaN, 0, null, Number.NaN)).toBe(0);

        const parsedBad = v2PayloadToMetadata(
            {
                offsetMs: Number.NaN,
                provider: 'lrclib.net',
                synced: true,
                syncedLyrics: [{ startMs: 1000, text: 'hello' }],
                trackKey: 'track:a',
            },
            makeSong('a', 'Song A'),
        );
        expect(parsedBad?.offsetMs).toBeNull();
    });

    it('synchronizes offsets to backend in web mode and preserves offsetMs + trackKey in adapter', async () => {
        expect(
            await saveOxLyricsOffset({
                offsetMs: Number.NaN,
                trackKey: 'track:web',
            }),
        ).toBe(false);
        expect(
            await saveOxLyricsOffset({
                offsetMs: 300,
                trackKey: '   ',
            }),
        ).toBe(false);
        expect(axiosPostMock).not.toHaveBeenCalled();

        expect(
            await saveOxLyricsOffset({
                offsetMs: 349.6,
                query: { artist: 'Artist', title: 'Song' },
                trackKey: 'track:web',
            }),
        ).toBe(true);
        expect(axiosPostMock).toHaveBeenCalledWith('http://127.0.0.1:5000/api/lyrics/offset', {
            offsetMs: 350,
            query: { artist: 'Artist', title: 'Song' },
            trackKey: 'track:web',
        });

        const syncedMapped = mapOxLyricsToStructuredLyrics({
            offsetMs: -225,
            source: 'lrclib.net',
            synced: true,
            syncedLyrics: [{ startMs: 1000, text: 'line 1' }],
            trackKey: 'track:web',
        });
        expect(syncedMapped[0].offsetMs).toBe(-225);
        expect(syncedMapped[0].trackKey).toBe('track:web');

        const rawLrcMapped = mapOxLyricsToStructuredLyrics({
            offsetMs: 180,
            rawLrc: '[00:01.00] line 1',
            source: 'lrclib.net',
            synced: false,
            trackKey: 'track:raw',
        });
        expect(rawLrcMapped[0].offsetMs).toBe(180);
        expect(rawLrcMapped[0].trackKey).toBe('track:raw');

        const plainMapped = mapOxLyricsToStructuredLyrics({
            offsetMs: Number.NaN,
            plainLyrics: 'plain line',
            source: 'lrclib',
            synced: false,
            trackKey: 'track:plain',
        });
        expect(plainMapped[0].offsetMs).toBeNull();
        expect(plainMapped[0].trackKey).toBe('track:plain');

        const lyricsSource = readFileSync(
            path.resolve(process.cwd(), 'src/renderer/features/lyrics/lyrics.tsx'),
            'utf8',
        );
        expect(lyricsSource).toContain('saveOxLyricsOffset');
        expect(lyricsSource).toContain('const cleanOffset = normalizeLyricsOffsetMs(offsetMs);');
    });

    it('loads each song own saved lyrics offset independently when switching tracks (including local lyrics)', async () => {
        const songA = makeSong('song-a', 'Song A');
        const songB = makeSong('song-b', 'Song B');
        const songC = makeSong('song-c', 'Song C', '[00:01.00] Embedded line');

        getLyricsV2Mock.mockImplementation(async (q: { id?: string }) => {
            if (q.id === 'song-a') {
                return {
                    offsetMs: 400,
                    provider: 'lrclib.net',
                    synced: true,
                    syncedLyrics: [{ startMs: 1000, text: 'A line' }],
                    trackKey: 'tk:a',
                };
            }
            return {
                offsetMs: -250,
                provider: 'lrclib.net',
                synced: true,
                syncedLyrics: [{ startMs: 1000, text: 'B line' }],
                trackKey: 'tk:b',
            };
        });
        getPrefsV2Mock.mockResolvedValue({
            offsetMs: 175,
            preferredProvider: null,
            trackKey: 'tk:c',
        });

        const runQuery = async (song: QueueSong) => {
            const opts = lyricsQueries.songLyrics(
                { query: { songId: song.id }, serverId: song._serverId },
                song,
            );
            const result = await opts.queryFn!({
                queryKey: opts.queryKey,
                signal: new AbortController().signal,
            } as any);
            queryClientCache.set(JSON.stringify(opts.queryKey), result);
            return result;
        };

        const resA = await runQuery(songA);
        expect(resA.selectedOffsetMs).toBe(400);

        const resB = await runQuery(songB);
        expect(resB.selectedOffsetMs).toBe(-250);

        const resARevisit = await runQuery(songA);
        expect(resARevisit.selectedOffsetMs).toBe(400);

        // With preferLocalLyrics enabled and embedded lyrics skipping remoteAuto, getPrefsV2 still restores song C offset
        mockSettingsState.preferLocalLyrics = true;
        const resC = await runQuery(songC);
        expect(resC.selectedOffsetMs).toBe(175);
        expect(getPrefsV2Mock).toHaveBeenCalledTimes(1);

        // Confirm lyrics.tsx resets structured index on song switch and lyrics-actions guards NaN input
        const lyricsSource = readFileSync(
            path.resolve(process.cwd(), 'src/renderer/features/lyrics/lyrics.tsx'),
            'utf8',
        );
        expect(lyricsSource).toContain(
            'previousSongIdRef.current = currentSongId;\n        setIndexState(0);',
        );
        const actionsSource = readFileSync(
            path.resolve(process.cwd(), 'src/renderer/features/lyrics/lyrics-actions.tsx'),
            'utf8',
        );
        expect(actionsSource).toContain('const normalized = normalizeLyricsOffsetMs(e);');
        expect(actionsSource).toContain('if (normalized === null)');
    });
});

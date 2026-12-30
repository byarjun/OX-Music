import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { axiosGetMock, downloadMock, parseFileMock, runtimeToken } = vi.hoisted(() => {
    const tokenRef = { value: 'launch-token-1' };
    const dlMock = vi.fn();
    (globalThis as Record<string, unknown>).window = {
        addEventListener: vi.fn(),
        api: {
            utils: {
                download: dlMock,
                getBackendToken: () => tokenRef.value,
            },
        },
        dispatchEvent: vi.fn(),
        location: {
            host: '127.0.0.1:5000',
            href: 'http://127.0.0.1:5000/',
            origin: 'http://127.0.0.1:5000',
        },
        open: vi.fn(),
        removeEventListener: vi.fn(),
    };
    return {
        axiosGetMock: vi.fn(),
        downloadMock: dlMock,
        parseFileMock: vi.fn(),
        runtimeToken: tokenRef,
    };
});

vi.mock('is-electron', () => ({
    default: () => true,
}));
vi.mock('music-metadata', () => ({
    parseFile: parseFileMock,
    selectCover: (pictures?: Array<{ data: Uint8Array; format?: string }>) => pictures?.[0] ?? null,
}));
vi.mock('axios', () => ({
    default: {
        get: axiosGetMock,
        interceptors: {
            request: { eject: vi.fn(), use: vi.fn(() => 0) },
            response: { eject: vi.fn(), use: vi.fn(() => 0) },
        },
        isCancel: () => false,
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
    logger: {
        debug: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
    },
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
vi.mock('idb-keyval', () => ({
    del: vi.fn(async () => {}),
    get: vi.fn(async () => undefined),
    set: vi.fn(async () => {}),
}));
vi.mock('/@/renderer/store', () => ({
    useCurrentServer: () => undefined,
}));
vi.mock('/@/renderer/api', async () => {
    const { OxCatalogController } = await import('../src/renderer/api/catalog/catalog-controller');
    return {
        api: {
            controller: {
                getDownloadUrl: OxCatalogController.getDownloadUrl,
            },
        },
    };
});
vi.mock('/@/shared/components/context-menu/context-menu', () => ({
    ContextMenu: { Item: () => null },
}));
vi.mock('/@/shared/components/toast/toast', () => ({
    toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() },
}));
vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (k: string) => k }),
}));

import {
    createBackendAuthMiddleware,
    isRequestBackendAuthorized,
} from '../src/main/backend/security';
import {
    addLocalRoots,
    clearLocalLibrary,
    initializeLocalLibraryConfig,
    isAllowedLocalPath,
    readLocalTrackArtwork,
    removeLocalTrack,
    resolveLocalFilePath,
    resolveLocalStreamInfo,
    resolveLocalStreamInfoAsync,
    scanLocalSources,
} from '../src/main/backend/services/local-library.service';
import {
    fetchOxLocalLibrary,
    getOxAlbumHistory,
    getOxFavoriteSongsList,
    getOxPlayHistory,
    getOxUserPlaylistsList,
    OxCatalogController,
    recordOxSongPlay,
    toggleOxFavoriteSong,
} from '../src/renderer/api/catalog/catalog-controller';
import { OX_CATALOG_SERVER_ID } from '../src/renderer/api/catalog/catalog-data-adapter';
import { startItemDownloads } from '../src/renderer/features/context-menu/actions/download-action';
import { cleanQueueForPersistence } from '../src/renderer/store/utils';
import { OX_STORAGE_KEYS } from '../src/renderer/utils/legacy-storage-migration';
import { QueueData, Song } from '../src/shared/types/domain-types';
import {
    refreshLocalBackendToken,
    refreshLocalTokensInSong,
    stripLocalBackendToken,
} from '../src/shared/utils/local-backend-url';

const createStorageMock = () => {
    const store = new Map<string, string>();
    return {
        clear: () => store.clear(),
        getItem: (key: string) => store.get(key) ?? null,
        key: (index: number) => Array.from(store.keys())[index] ?? null,
        get length() {
            return store.size;
        },
        removeItem: (key: string) => {
            store.delete(key);
        },
        setItem: (key: string, value: string) => {
            store.set(key, String(value));
        },
    };
};

describe('H5 local music persistence & access control', () => {
    let tempRoot = '';
    let musicDir = '';
    let subDir = '';
    let outsideDir = '';
    let configFile = '';
    let storage: ReturnType<typeof createStorageMock>;
    const apiClientProps = { serverId: OX_CATALOG_SERVER_ID };

    beforeEach(async () => {
        vi.useFakeTimers();
        runtimeToken.value = 'launch-token-1';
        axiosGetMock.mockReset();
        downloadMock.mockReset();
        parseFileMock.mockReset();

        storage = createStorageMock();
        vi.stubGlobal('localStorage', storage);
        vi.stubGlobal('window', {
            addEventListener: vi.fn(),
            api: {
                utils: {
                    download: downloadMock,
                    getBackendToken: () => runtimeToken.value,
                },
            },
            dispatchEvent: vi.fn(),
            location: {
                host: '127.0.0.1:5000',
                href: 'http://127.0.0.1:5000/',
                origin: 'http://127.0.0.1:5000',
            },
            open: vi.fn(),
            removeEventListener: vi.fn(),
        });

        tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'ox-h5-local-'));
        musicDir = path.join(tempRoot, 'Music');
        subDir = path.join(musicDir, 'ExcludedFolder');
        outsideDir = path.join(tempRoot, 'Outside');
        configFile = path.join(tempRoot, 'config', 'local-library-roots.json');

        await fs.mkdir(subDir, { recursive: true });
        await fs.mkdir(outsideDir, { recursive: true });
        await fs.writeFile(path.join(musicDir, 'alpha.mp3'), Buffer.from('alpha-audio-data'));
        await fs.writeFile(path.join(musicDir, 'beta.mp3'), Buffer.from('beta-audio-data'));
        await fs.writeFile(path.join(musicDir, 'cover.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
        await fs.writeFile(path.join(subDir, 'nested.mp3'), Buffer.from('nested-audio-data'));
        await fs.writeFile(path.join(subDir, 'cover.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe1]));
        await fs.writeFile(path.join(outsideDir, 'private.mp3'), Buffer.from('private-audio-data'));

        await initializeLocalLibraryConfig(configFile);
    });

    afterEach(async () => {
        vi.useRealTimers();
        await clearLocalLibrary();
        vi.unstubAllGlobals();
        if (tempRoot) {
            await fs.rm(tempRoot, { force: true, recursive: true });
        }
    });

    it('H5.1: persists token-free local artwork URLs and refreshes the current session token after restart', async () => {
        const rawLocalUrl = 'http://127.0.0.1:5000/api/local/artwork?path=%2Fmusic%2Fa.mp3';
        const externalUrl = 'https://cdn.example.com/cover.jpg?token=keep-me';

        expect(stripLocalBackendToken(`${rawLocalUrl}&token=stale-token`)).toBe(rawLocalUrl);
        expect(stripLocalBackendToken(externalUrl)).toBe(externalUrl);
        expect(refreshLocalBackendToken(`${rawLocalUrl}&token=stale-token`, 'fresh-tok')).toBe(
            `${rawLocalUrl}&token=fresh-tok`,
        );
        expect(
            refreshLocalBackendToken(`${rawLocalUrl}&token=stale-token`, 'fresh-tok'),
        ).not.toContain('stale-token');
        expect(refreshLocalBackendToken(externalUrl, 'fresh-tok')).toBe(externalUrl);

        axiosGetMock.mockResolvedValueOnce({
            data: {
                folders: [],
                roots: ['/music'],
                scannedAt: '2026-12-30T00:00:00.000Z',
                songs: [
                    {
                        album: 'Local Album',
                        albumArtist: 'Local Artist',
                        artist: 'Local Artist',
                        artists: ['Local Artist'],
                        bitRate: 320,
                        channels: 2,
                        codec: 'MP3',
                        container: 'mp3',
                        discNumber: 1,
                        durationMs: 180000,
                        fileName: 'a.mp3',
                        folderId: 'folder_1',
                        folderName: 'music',
                        folderPath: '/music',
                        genres: [],
                        hasArtwork: true,
                        id: 'local_h5_art_1',
                        modifiedAt: '2026-12-30T00:00:00.000Z',
                        path: '/music/a.mp3',
                        rootPath: '/music',
                        sampleRate: 44100,
                        size: 1234,
                        title: 'Local Track',
                        trackNumber: 1,
                        year: 2026,
                    },
                ],
            },
        });

        const { songs } = await fetchOxLocalLibrary();
        const [song] = songs;
        expect(song.imageUrl).toContain('token=launch-token-1');

        // Persist across favorites, playlist, history, image cache, and queue persistence
        toggleOxFavoriteSong(song);
        const playlist = await OxCatalogController.createPlaylist({
            apiClientProps,
            body: { name: 'Local Persisted' },
        });
        await OxCatalogController.addToPlaylist({
            apiClientProps,
            body: { songId: [song.id] },
            query: { id: playlist!.id },
        });
        recordOxSongPlay(song, { playedMs: 60000 });
        vi.advanceTimersByTime(1100);

        for (const key of [
            OX_STORAGE_KEYS.favorites,
            OX_STORAGE_KEYS.playlists,
            `${OX_STORAGE_KEYS.playlistSongsPrefix}${playlist!.id}`,
            OX_STORAGE_KEYS.playHistory,
            OX_STORAGE_KEYS.imageCache,
        ]) {
            const rawValue = storage.getItem(key) || '';
            expect(rawValue).not.toContain('token=launch-token-1');
            expect(rawValue).not.toContain('token=');
        }

        const queueData = {
            default: ['u1'],
            priority: [],
            shuffled: [],
            songs: { u1: { ...song, _uniqueId: 'u1' } },
        } as unknown as QueueData;
        const cleanedQueue = cleanQueueForPersistence(queueData);
        expect(cleanedQueue.songs.u1.imageUrl).not.toContain('token=');
        expect(cleanedQueue.songs.u1.artists[0].imageUrl).not.toContain('token=');

        // Simulate cold restart with a new random backend token
        runtimeToken.value = 'launch-token-2';
        expect(getOxFavoriteSongsList()[0].imageUrl).toContain('token=launch-token-2');
        expect(getOxFavoriteSongsList()[0].artists[0].imageUrl).toContain('token=launch-token-2');
        expect(getOxUserPlaylistsList()[0].imageUrl).toContain('token=launch-token-2');
        expect(getOxPlayHistory()[0].song.imageUrl).toContain('token=launch-token-2');
        expect(getOxAlbumHistory()).toEqual([]);

        const imgReq = OxCatalogController.getImageRequest?.({
            apiClientProps,
            query: { id: song.id },
        });
        expect(imgReq?.url).toContain('token=launch-token-2');
        expect(imgReq?.cacheKey).not.toContain('token=');

        const refreshedQueueSong = refreshLocalTokensInSong(cleanedQueue.songs.u1);
        expect(refreshedQueueSong.imageUrl).toContain('token=launch-token-2');

        // Confirm per-launch token enforcement remains strict
        const authMiddleware = createBackendAuthMiddleware(() => 'launch-token-2');
        expect(
            isRequestBackendAuthorized(
                {
                    header: () => undefined,
                    method: 'GET',
                    path: '/local/artwork',
                    query: {},
                } as any,
                'launch-token-2',
            ),
        ).toBe(false);
        expect(
            isRequestBackendAuthorized(
                {
                    header: () => undefined,
                    method: 'GET',
                    path: '/local/artwork',
                    query: { token: 'launch-token-1' },
                } as any,
                'launch-token-2',
            ),
        ).toBe(false);
        expect(
            isRequestBackendAuthorized(
                {
                    header: () => undefined,
                    method: 'GET',
                    path: '/local/artwork',
                    query: { token: 'launch-token-2' },
                } as any,
                'launch-token-2',
            ),
        ).toBe(true);

        const statusSpy = vi.fn(() => ({ json: vi.fn() }));
        authMiddleware(
            {
                header: () => undefined,
                method: 'GET',
                path: '/local/artwork',
                query: { token: 'launch-token-1' },
            } as any,
            { status: statusSpy } as any,
            vi.fn(),
        );
        expect(statusSpy).toHaveBeenCalledWith(401);
    });

    it('H5.2: blocks excluded files and excluded folders by ID, direct path, and symlink alias', async () => {
        parseFileMock.mockResolvedValue({
            common: { album: 'Test', artist: 'Artist', title: 'Track' },
            format: { codec: 'MP3', container: 'MPEG', duration: 90 },
        });
        await addLocalRoots([musicDir]);

        const scan = await scanLocalSources();
        const alpha = scan.songs.find((s) => s.fileName === 'alpha.mp3')!;
        const beta = scan.songs.find((s) => s.fileName === 'beta.mp3')!;
        const nested = scan.songs.find((s) => s.fileName === 'nested.mp3')!;
        const symlinkToAlpha = path.join(musicDir, 'alpha-link.mp3');
        await fs.symlink(alpha.path, symlinkToAlpha);

        expect((await removeLocalTrack(alpha.id)).removed).toBe(true);

        expect(isAllowedLocalPath(alpha.path)).toBe(false);
        expect(isAllowedLocalPath(symlinkToAlpha)).toBe(false);
        expect(resolveLocalFilePath(alpha.id)).toBeNull();
        expect(resolveLocalFilePath(alpha.path)).toBeNull();
        expect(resolveLocalFilePath(symlinkToAlpha)).toBeNull();
        expect(resolveLocalStreamInfo(alpha.path)).toBeNull();
        expect(await resolveLocalStreamInfoAsync(alpha.id)).toBeNull();
        expect(await readLocalTrackArtwork(alpha.path)).toBeNull();
        expect(await readLocalTrackArtwork(alpha.id)).toBeNull();

        // Sibling non-excluded file remains accessible
        expect(resolveLocalFilePath(beta.id)).toBe(beta.path);
        expect(resolveLocalStreamInfo(beta.path)?.filePath).toBe(beta.path);

        // Excluded directory blocks files contained within it
        const persisted = JSON.parse(await fs.readFile(configFile, 'utf8'));
        persisted.excludedFiles.push(subDir);
        await fs.writeFile(configFile, JSON.stringify(persisted), 'utf8');
        await initializeLocalLibraryConfig(configFile);

        expect(isAllowedLocalPath(nested.path)).toBe(false);
        expect(resolveLocalFilePath(nested.id)).toBeNull();
        expect(resolveLocalFilePath(nested.path)).toBeNull();
        expect(await resolveLocalStreamInfoAsync(nested.id)).toBeNull();
        expect(await readLocalTrackArtwork(nested.path)).toBeNull();
        const rescan = await scanLocalSources();
        expect(rescan.songs.map((s) => s.fileName)).toEqual(['beta.mp3']);
    });

    it('H5.3: restores trackPathById after cold restart and safely lazy-indexes legacy configs', async () => {
        parseFileMock.mockResolvedValue({
            common: { album: 'Persisted', artist: 'Artist', title: 'Alpha' },
            format: { codec: 'MP3', container: 'MPEG', duration: 120 },
        });
        await addLocalRoots([musicDir]);
        const initialScan = await scanLocalSources();
        const alpha = initialScan.songs.find((s) => s.fileName === 'alpha.mp3')!;

        // Inject tampered entries into persisted config before cold restart
        const rawConfig = JSON.parse(await fs.readFile(configFile, 'utf8'));
        expect(rawConfig.tracks[alpha.id]).toBe(alpha.path);
        rawConfig.tracks.local_outside = path.join(outsideDir, 'private.mp3');
        rawConfig.tracks.local_spoofed = path.join(musicDir, 'beta.mp3');
        await fs.writeFile(configFile, JSON.stringify(rawConfig), 'utf8');

        // Cold restart reloads persisted validated mapping without rescanning
        await initializeLocalLibraryConfig(configFile);
        expect(resolveLocalFilePath(alpha.id)).toBe(alpha.path);
        expect(resolveLocalStreamInfo(alpha.id)?.filePath).toBe(alpha.path);
        expect(resolveLocalFilePath('local_outside')).toBeNull();
        expect(resolveLocalFilePath('local_spoofed')).toBeNull();

        // Legacy config without `tracks` map lazily indexes allowedRoots while blocking outside/excluded
        await fs.writeFile(
            configFile,
            JSON.stringify({
                excludedFiles: [path.join(musicDir, 'beta.mp3')],
                roots: [musicDir],
            }),
            'utf8',
        );
        await initializeLocalLibraryConfig(configFile);
        parseFileMock.mockClear();

        const betaId = initialScan.songs.find((s) => s.fileName === 'beta.mp3')!.id;
        expect(resolveLocalFilePath(alpha.id)).toBeNull();
        expect((await resolveLocalStreamInfoAsync(alpha.id))?.filePath).toBe(alpha.path);
        expect(parseFileMock).not.toHaveBeenCalled();
        expect(await resolveLocalStreamInfoAsync(betaId)).toBeNull();
        expect(resolveLocalFilePath(path.join(outsideDir, 'private.mp3'))).toBeNull();
    });

    it('H5.4: uses getCachedOxSong in getDownloadUrl and blocks local_ tracks from downloads', () => {
        const persistedSong: Song = {
            _itemType: 'song',
            _serverId: OX_CATALOG_SERVER_ID,
            _serverType: 'subsonic',
            album: 'Night Drive',
            albumArtistName: 'Synth Act',
            albumArtists: [],
            albumId: 'MPREb_123',
            artistName: 'Synth Act',
            artists: [
                {
                    id: 'UC1',
                    imageId: null,
                    imageUrl: null,
                    name: 'Synth Act',
                    userFavorite: false,
                    userRating: null,
                },
            ],
            bitDepth: 16,
            bitRate: 256,
            blurHash: null,
            bpm: null,
            channels: 2,
            codec: 'aac',
            comment: null,
            compilation: false,
            container: 'm4a',
            createdAt: '2026-12-30T00:00:00.000Z',
            date: null,
            discNumber: 1,
            discSubtitle: null,
            duration: 210000,
            explicitStatus: null,
            folderId: null,
            gain: null,
            genres: [],
            id: 'srvSong1234',
            imageId: 'https://lh3.googleusercontent.com/cover=w544-h544',
            imageUrl: 'https://lh3.googleusercontent.com/cover=w544-h544',
            lastPlayedAt: null,
            libraryId: 1,
            libraryName: 'OX Music',
            lyrics: null,
            mbzAlbumId: null,
            mbzAlbumType: null,
            mbzRecordingId: null,
            mbzReleaseGroupId: null,
            mbzTrackId: null,
            missing: false,
            name: 'Neon Pulse',
            originalDate: null,
            originalYear: null,
            participants: null,
            path: null,
            peak: null,
            playCount: 0,
            playlistItemId: 'srvSong1234',
            releaseDate: null,
            releaseYear: 2026,
            sampleRate: 44100,
            size: 0,
            sortName: 'Neon Pulse',
            tags: null,
            thumbHash: null,
            trackNumber: 1,
            trackSubtitle: null,
            updatedAt: '2026-12-30T00:00:00.000Z',
            userFavorite: true,
            userRating: null,
            videoId: 'srvSong1234',
            year: 2026,
        } as unknown as Song;

        // Seed only localStorage favorites (NOT in-memory cachedSongs)
        storage.setItem(OX_STORAGE_KEYS.favorites, JSON.stringify([persistedSong]));

        const downloadUrl = OxCatalogController.getDownloadUrl({
            apiClientProps,
            query: { id: persistedSong.id },
        });
        expect(downloadUrl).toContain('/stream/srvSong1234?');
        expect(downloadUrl).toContain('filename=Synth+Act+-+Neon+Pulse');
        expect(downloadUrl).toContain('title=Neon+Pulse');
        expect(downloadUrl).toContain('artist=Synth+Act');
        expect(downloadUrl).toContain('album=Night+Drive');
        expect(downloadUrl).toContain('token=launch-token-1');

        // Local tracks are never downloadable server tracks
        expect(
            OxCatalogController.getDownloadUrl({
                apiClientProps,
                query: { id: 'local_abc123' },
            }),
        ).toBe('');
        expect(startItemDownloads(['local_abc123'], OX_CATALOG_SERVER_ID)).toBe(0);
        expect(downloadMock).not.toHaveBeenCalled();

        expect(startItemDownloads(['local_abc123', persistedSong.id], OX_CATALOG_SERVER_ID)).toBe(
            1,
        );
        expect(downloadMock).toHaveBeenCalledTimes(1);
        expect(downloadMock).toHaveBeenCalledWith(downloadUrl);
    });
});

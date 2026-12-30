import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSettingsState } = vi.hoisted(() => ({
    mockSettingsState: {
        skipBackwardSeconds: 5,
        skipForwardSeconds: 5,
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
vi.mock('/@/shared/types/features-types', async () => import('../src/shared/types/features-types'));
vi.mock('/@/shared/types/domain-types', async () => import('../src/shared/types/domain-types'));
vi.mock('/@/shared/types/types', async () => import('../src/shared/types/types'));
vi.mock(
    '/@/shared/utils/local-backend-url',
    async () => import('../src/shared/utils/local-backend-url'),
);
vi.mock(
    '/@/shared/utils/youtube-video-id',
    async () => import('../src/shared/utils/youtube-video-id'),
);
vi.mock(
    '/@/renderer/features/lyrics/api/lyrics-utils',
    async () => import('../src/renderer/features/lyrics/api/lyrics-utils'),
);
vi.mock(
    '/@/renderer/api/catalog/catalog-data-adapter',
    async () => import('../src/renderer/api/catalog/catalog-data-adapter'),
);
vi.mock('/@/renderer/events/events', async () => import('../src/renderer/events/events'));
vi.mock(
    '/@/renderer/events/event-emitter',
    async () => import('../src/renderer/events/event-emitter'),
);
vi.mock('/@/renderer/lib/zustand', async () => import('../src/renderer/lib/zustand'));
vi.mock('/@/renderer/utils/shuffle', async () => import('../src/renderer/utils/shuffle'));
vi.mock('/@/renderer/utils/logger', () => ({
    logger: {
        debug: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
    },
}));
vi.mock(
    '/@/renderer/features/player/engine/playback-context',
    async () => import('../src/renderer/features/player/engine/playback-context'),
);
vi.mock(
    '/@/renderer/features/player/engine/playback-history',
    async () => import('../src/renderer/features/player/engine/playback-history'),
);
vi.mock('/@/renderer/features/radio/hooks/use-radio-player', () => ({
    useRadioStore: {
        getState: () => ({
            currentStreamUrl: null,
            metadata: {},
            status: 'stopped',
        }),
    },
}));
vi.mock('/@/renderer/store/settings.store', () => ({
    useSettingsStore: {
        getState: () => ({
            general: {
                resume: false,
                skipButtons: mockSettingsState,
                upNextQueue: false,
            },
            playback: {
                webAudio: false,
            },
        }),
    },
}));
vi.mock('/@/renderer/api', () => ({
    api: { controller: {} },
}));
vi.mock('/@/renderer/api/query-keys', async () => import('../src/renderer/api/query-keys'));
vi.mock('/@/renderer/features/songs/api/songs-api', () => ({
    songsQueries: {
        list: (args: unknown) => ({ queryFn: vi.fn(), queryKey: ['songs', 'list', args] }),
        random: (args: unknown) => ({ queryFn: vi.fn(), queryKey: ['songs', 'random', args] }),
        similar: (args: unknown) => ({ queryFn: vi.fn(), queryKey: ['songs', 'similar', args] }),
    },
}));
vi.mock('/@/renderer/api/catalog/catalog-controller', () => ({
    fetchOxNextRadio: vi.fn(),
    fetchOxRelatedPage: vi.fn(),
    getOxAlbumPlaylistId: vi.fn(),
    getOxAllPlaylistSongs: vi.fn(),
    getOxFavoriteSongsList: vi.fn(),
    getOxPlayHistory: vi.fn(),
    isSongFavorite: () => false,
    prefetchNextTrackAssets: vi.fn(),
}));
vi.mock('/@/renderer/features/player/audio-player/hooks/use-stream-url', () => ({
    getSongUrl: vi.fn(),
    useSongUrl: () => undefined,
}));
vi.mock('/@/renderer/features/player/audio-player/hooks/use-player-events', () => ({
    usePlayerEvents: vi.fn(),
}));
vi.mock('/@/renderer/features/settings/components/playback/mpv-properties', () => ({
    getMpvProperties: () => ({}),
}));
vi.mock('/@/renderer/features/player/context/player-context', () => ({
    usePlayer: () => ({}),
}));
vi.mock('/@/renderer/features/player/hooks/use-webaudio', () => ({
    useWebAudio: () => ({ webAudio: undefined }),
}));
vi.mock('idb-keyval', () => ({
    del: vi.fn(async () => {}),
    get: vi.fn(async () => undefined),
    set: vi.fn(async () => {}),
}));
vi.mock(
    '/@/renderer/store/timestamp.store',
    async () => import('../src/renderer/store/timestamp.store'),
);
vi.mock('/@/renderer/store/utils', () => ({
    migratePlayerStorePersist: vi.fn(async () => {}),
    playerStoreStorage: {
        getItem: vi.fn(async () => null),
        removeItem: vi.fn(async () => {}),
        setItem: vi.fn(async () => {}),
    },
}));
vi.mock('/@/renderer/store', async () => {
    const playerStore = await import('../src/renderer/store/player.store');
    return {
        AUTO_DJ_STRATEGY: {
            ALBUM: 'album',
            ARTIST: 'artist',
            GENRE: 'genre',
            RANDOM: 'random',
            SIMILAR: 'similar',
        },
        isShuffleEnabled: playerStore.isShuffleEnabled,
        mapShuffledToQueueIndex: playerStore.mapShuffledToQueueIndex,
        setMpvInitialized: vi.fn(),
        updateQueueSong: vi.fn(),
        useMpvInitialized: () => false,
        useMpvSettings: () => ({}),
        usePlaybackSettings: () => ({}),
        usePlayerActions: () => ({}),
        usePlayerData: () => ({}),
        usePlayerMuted: () => false,
        usePlayerProperties: () => ({}),
        usePlayerRepeat: () => 'none',
        usePlayerSong: () => undefined,
        usePlayerStore: playerStore.usePlayerStoreBase,
        usePlayerStoreBase: playerStore.usePlayerStoreBase,
        usePlayerVolume: () => 100,
        useSettingsStore: Object.assign(() => undefined, { getState: () => ({}) }),
    };
});
vi.mock('/@/renderer/features/player/audio-player/engine/web-player-engine', () => ({
    WebPlayerEngine: () => null,
}));
vi.mock('/@/shared/components/toast/toast', () => ({
    toast: { error: vi.fn(), hide: vi.fn(), info: vi.fn(), show: vi.fn() },
}));
vi.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (k: string) => k }),
}));

import type { QueueSong, Song } from '../src/shared/types/domain-types';

import { queryKeys } from '../src/renderer/api/query-keys';
import {
    runMpvAutoNext,
    runReplaceMpvQueue,
} from '../src/renderer/features/player/audio-player/engine/mpv-player-engine';
import { cancelActiveCrossfade } from '../src/renderer/features/player/audio-player/web-player';
import { createZustandPlaybackStoreAdapter } from '../src/renderer/features/player/engine/playback-controller';
import { usePlayerStoreBase } from '../src/renderer/store/player.store';
import { useTimestampStoreBase } from '../src/renderer/store/timestamp.store';
import { Play, PlayerRepeat, PlayerShuffle, PlayerStatus } from '../src/shared/types/types';

function makeSong(id: string, overrides: Partial<Song> = {}): Song {
    return {
        _serverId: 'ox',
        album: 'Album 1',
        albumId: 'album-1',
        artistName: 'Artist 1',
        duration: 180_000,
        id,
        name: `Song ${id}`,
        ...overrides,
    } as Song;
}

describe('H4 playback initiation, skip forward, shuffle, and crossfade correctness', () => {
    beforeEach(() => {
        usePlayerStoreBase.getState().clearQueue();
        usePlayerStoreBase.setState((state) => {
            state.player.repeat = PlayerRepeat.NONE;
            state.player.shuffle = PlayerShuffle.NONE;
            state.player.status = PlayerStatus.PAUSED;
        });
        useTimestampStoreBase.setState({ timestamp: 0 });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('H4.1: uses distinct query keys per album/item and guards stale replace fetches + clears timeouts', () => {
        const keyA = queryKeys.player.fetch({
            id: ['album-a'],
            itemType: 'album',
            serverId: 'srv-1',
        });
        const keyB = queryKeys.player.fetch({
            id: ['album-b'],
            itemType: 'album',
            serverId: 'srv-1',
        });
        expect(keyA).not.toEqual(keyB);
        expect(keyA.slice(0, 2)).toEqual(['player', 'fetch']);

        const source = readFileSync(
            resolve(process.cwd(), 'src/renderer/features/player/context/player-context.tsx'),
            'utf8',
        );
        expect(source).toContain('replaceRequestGenerationRef');
        expect(source).toContain('queryKeys.player.fetch({ id, itemType, serverId })');
        expect(source).toContain('if (isStaleRequest())');
        expect(source).toContain('finally {\n                clearFetchFeedback();');
    });

    it('H4.2: ignores stale MPV queue replacement, pauses/switches during auto-next, and compares _uniqueId', async () => {
        let gen = 0;
        let currentSong = { _uniqueId: 'u1', id: 'same-id' };
        let nextSong: undefined | { _uniqueId: string; id: string } = {
            _uniqueId: 'u2',
            id: 'same-id',
        };
        let isPlaying = true;
        const setQueueCalls: Array<[string | undefined, string | undefined]> = [];
        const autoNextCalls: Array<string | undefined> = [];

        let resolveFirstCurrent!: (url: string | undefined) => void;
        const slowReplace = runReplaceMpvQueue({
            getIsRadioActive: () => false,
            getPlayerData: () => ({ currentSong, nextSong }),
            isCurrentGeneration: (g) => g === gen,
            nextGeneration: () => ++gen,
            onSetQueue: (cur, next) => setQueueCalls.push([cur, next]),
            resolveSongUrl: (song: { _uniqueId: string }) => {
                if (song._uniqueId === 'u1') {
                    return new Promise((res) => {
                        resolveFirstCurrent = res;
                    });
                }
                return Promise.resolve(`url:${song._uniqueId}`);
            },
        });

        // User immediately switches to u3 (same song id as u4 to also verify _uniqueId comparison)
        currentSong = { _uniqueId: 'u3', id: 'dup' };
        nextSong = { _uniqueId: 'u4', id: 'dup' };
        const fastOk = await runReplaceMpvQueue({
            getIsRadioActive: () => false,
            getPlayerData: () => ({ currentSong, nextSong }),
            isCurrentGeneration: (g) => g === gen,
            nextGeneration: () => ++gen,
            onSetQueue: (cur, next) => setQueueCalls.push([cur, next]),
            resolveSongUrl: async (song: { _uniqueId: string }) => `url:${song._uniqueId}`,
        });
        expect(fastOk).toBe(true);
        expect(setQueueCalls).toEqual([['url:u3', 'url:u4']]);

        // Slow u1 finishes late -> must NOT overwrite u3/u4
        resolveFirstCurrent('url:u1');
        expect(await slowReplace).toBe(false);
        expect(setQueueCalls).toEqual([['url:u3', 'url:u4']]);

        // Auto-next paused mid-await -> must NOT call onAutoNext
        let resolveAutoNext!: (url: string | undefined) => void;
        const autoNextPromise = runMpvAutoNext({
            getIsPlaying: () => isPlaying,
            getIsRadioActive: () => false,
            getPlayerData: () => ({ currentSong, nextSong }),
            isCurrentGeneration: (g) => g === gen,
            nextGeneration: () => ++gen,
            onAutoNext: (url) => autoNextCalls.push(url),
            resolveSongUrl: () =>
                new Promise((res) => {
                    resolveAutoNext = res;
                }),
        });
        isPlaying = false;
        resolveAutoNext('url:u4');
        expect(await autoNextPromise).toBe(false);
        expect(autoNextCalls).toEqual([]);
    });

    it('H4.3: clamps Skip Forward using seconds (not ms) and selects the shuffled active track', () => {
        const s1 = makeSong('s1', { duration: 600_000 }); // 10 min
        const s2 = makeSong('s2', { duration: 240_000 }); // 4 min
        const s3 = makeSong('s3', { duration: 120_000 }); // 2 min

        usePlayerStoreBase.getState().setQueue([s1, s2, s3], 2, 0);
        useTimestampStoreBase.setState({ timestamp: 118 });
        usePlayerStoreBase.getState().mediaSkipForward(5);
        expect(useTimestampStoreBase.getState().timestamp).toBe(119);

        // Shuffle active: player.index = 0 points to queue index 2 (s3, 120s), not index 0 (s1, 600s)
        usePlayerStoreBase.setState((state) => {
            state.player.shuffle = PlayerShuffle.TRACK;
            state.queue.shuffled = [2, 1, 0];
            state.player.index = 0;
        });
        useTimestampStoreBase.setState({ timestamp: 118 });
        usePlayerStoreBase.getState().mediaSkipForward(5);
        expect(useTimestampStoreBase.getState().timestamp).toBe(119);
    });

    it('H4.4: keeps shuffle indices coherent across auto-advance, clear, move, album jumps, setQueue, and Play.NEXT', () => {
        const songs = [
            makeSong('a1', { albumId: 'A' }),
            makeSong('a2', { albumId: 'A' }),
            makeSong('b1', { albumId: 'B' }),
            makeSong('c1', { albumId: 'C' }),
        ];

        usePlayerStoreBase.getState().setQueue(songs, 0, 0);
        usePlayerStoreBase.setState((state) => {
            state.player.shuffle = PlayerShuffle.TRACK;
            // Shuffled order: b1(2), a1(0), c1(3), a2(1)
            state.queue.shuffled = [2, 0, 3, 1];
            state.player.index = 0;
        });

        // Auto-advance via adapter plays shuffled[1] (a1), not default index 1 (a2)
        const adapter = createZustandPlaybackStoreAdapter();
        adapter.playNextInOrder?.();
        expect(usePlayerStoreBase.getState().getCurrentSong()?.id).toBe('a1');
        expect(usePlayerStoreBase.getState().player.index).toBe(1);

        // clearSelected removes b1 (before current in both default and shuffled) and keeps a1 active
        const queueItems = usePlayerStoreBase.getState().getQueue().items as QueueSong[];
        const b1Item = queueItems.find((item) => item.id === 'b1')!;
        usePlayerStoreBase.getState().clearSelected([b1Item]);
        expect(usePlayerStoreBase.getState().getCurrentSong()?.id).toBe('a1');
        expect(usePlayerStoreBase.getState().player.index).toBe(0);

        // moveSelectedToTop / Bottom / Next keep current track a1 active while shuffled
        const afterClear = usePlayerStoreBase.getState().getQueue().items as QueueSong[];
        const c1Item = afterClear.find((item) => item.id === 'c1')!;
        usePlayerStoreBase.getState().moveSelectedToTop([c1Item]);
        expect(usePlayerStoreBase.getState().getCurrentSong()?.id).toBe('a1');

        const afterTop = usePlayerStoreBase.getState().getQueue().items as QueueSong[];
        const a2Item = afterTop.find((item) => item.id === 'a2')!;
        usePlayerStoreBase.getState().moveSelectedToBottom([a2Item]);
        expect(usePlayerStoreBase.getState().getCurrentSong()?.id).toBe('a1');

        usePlayerStoreBase.getState().moveSelectedToNext([c1Item]);
        expect(usePlayerStoreBase.getState().getCurrentSong()?.id).toBe('a1');

        // Album jumps use shuffled order (a1 -> c1 album C)
        usePlayerStoreBase.getState().mediaNext(true);
        expect(usePlayerStoreBase.getState().getCurrentSong()?.albumId).toBe('C');
        usePlayerStoreBase.getState().mediaPrevious(true);
        expect(usePlayerStoreBase.getState().getCurrentSong()?.albumId).toBe('A');

        // setQueue while shuffle is active clears old songs/priority and plays requested track index 1
        usePlayerStoreBase.getState().setQueue([makeSong('x1'), makeSong('x2')], 1, 0);
        const afterSetQueue = usePlayerStoreBase.getState();
        expect(Object.keys(afterSetQueue.queue.songs)).toHaveLength(2);
        expect(afterSetQueue.queue.priority).toEqual([]);
        expect(afterSetQueue.player.index).toBe(0);
        expect(afterSetQueue.getCurrentSong()?.id).toBe('x2');

        // Play.NEXT / Play.NEXT_SHUFFLE with empty shuffled array must not compute NaN insert index
        usePlayerStoreBase.setState((state) => {
            state.player.shuffle = PlayerShuffle.TRACK;
            state.queue.shuffled = [];
            state.player.index = 1;
        });
        usePlayerStoreBase.getState().addToQueueByType([makeSong('n1')], Play.NEXT);
        usePlayerStoreBase.getState().addToQueueByType([makeSong('n2')], Play.NEXT_SHUFFLE);
        const defaultIds = usePlayerStoreBase
            .getState()
            .getQueue()
            .items.map((s) => s.id);
        expect(defaultIds).toContain('n1');
        expect(defaultIds).toContain('n2');
        expect(defaultIds.length).toBe(4);
    });

    it('H4.5: cancels incoming crossfade deck and resets transition state when Repeat One activates', () => {
        const p1Pause = vi.fn();
        const p2Pause = vi.fn();
        const p1SetVol = vi.fn();
        const p2SetVol = vi.fn();
        const setIsTransitioning = vi.fn();
        const crossfadeStateRef: { current: any } = {
            current: { fadeSpan: 5, playAttempted: true, player: 'player1', startedAtTimeLeft: 5 },
        };
        const gaplessStateRef: { current: any } = {
            current: { player: 1, primed: true, started: true, warming: false },
        };

        cancelActiveCrossfade({
            activeNum: 1,
            crossfadeStateRef,
            gaplessStateRef,
            player1: {
                ref: { getInternalPlayer: () => ({ pause: p1Pause }) },
                setVolume: p1SetVol,
            },
            player2: {
                ref: { getInternalPlayer: () => ({ pause: p2Pause }) },
                setVolume: p2SetVol,
            },
            setIsTransitioning,
            volume: 80,
        });

        expect(crossfadeStateRef.current).toBeNull();
        expect(gaplessStateRef.current).toBeNull();
        expect(setIsTransitioning).toHaveBeenCalledWith(false);
        expect(p1SetVol).toHaveBeenCalledWith(80);
        expect(p1Pause).not.toHaveBeenCalled();
        expect(p2SetVol).toHaveBeenCalledWith(0);
        expect(p2Pause).toHaveBeenCalledTimes(1);
    });
});

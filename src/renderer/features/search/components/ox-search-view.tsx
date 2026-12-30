import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import isElectron from 'is-electron';
import {
    KeyboardEvent as ReactKeyboardEvent,
    MouseEvent as ReactMouseEvent,
    useCallback,
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, useNavigate, useNavigationType, useSearchParams } from 'react-router';

import styles from './ox-search-view.module.css';

import {
    cacheOxSongs,
    fetchOxLocalLibrary,
    getOxFavoriteSongsList,
    getOxUserPlaylistsList,
    getStoredPlaylistSongs,
    prefetchOxAlbumPage,
    prefetchOxArtistPage,
    prefetchOxPlaylistPage,
    toggleOxFavoriteSong,
    useOxArtistCover,
} from '/@/renderer/api/catalog/catalog-controller';
import {
    mapOxAlbumToAlbum,
    mapOxArtistToAlbumArtist,
    mapOxPlaylistToPlaylist,
    mapOxSongToSong,
    OX_CATALOG_SERVER_ID,
    OxAlbumItem,
    OxArtistItem,
    OxPlaylistItem,
    OxSongItem,
    upgradeThumbnailUrl,
} from '/@/renderer/api/catalog/catalog-data-adapter';
import { ContextMenuController } from '/@/renderer/features/context-menu/context-menu-controller';
import { usePlayer } from '/@/renderer/features/player/context/player-context';
import {
    FilterKey,
    formatSearchDuration,
    isNonVideoSearchItem,
    normalizeSearchFilter,
    sanitizeSearchSummaries,
    SEARCH_FILTER_OPTIONS,
    SearchSummaryShelf,
} from '/@/renderer/features/search/utils/ox-search-utils';
import { OxEmptyState, OxSongRow } from '/@/renderer/features/shared/components/ox-library-items';
import {
    CenteredLoader,
    PageLoadTransition,
} from '/@/renderer/features/shared/components/page-skeletons';
import { deriveSearchFilteredState } from '/@/renderer/features/shared/utils/navigation-state';
import { AppRoute } from '/@/renderer/router/routes';
import { useIsOnline, usePlayerSong, usePlayerStatus } from '/@/renderer/store';
import { isLocalSongId } from '/@/renderer/store/network.store';
import { ExplicitIndicator } from '/@/shared/components/explicit-indicator/explicit-indicator';
import { Icon } from '/@/shared/components/icon/icon';
import { SmartCoverImg } from '/@/shared/components/image/smart-cover-img';
import { Spinner } from '/@/shared/components/spinner/spinner';
import { ExplicitStatus, LibraryItem } from '/@/shared/types/domain-types';
import { Play, PlayerStatus } from '/@/shared/types/types';

const OX_API_BASE =
    typeof window !== 'undefined' && !isElectron() && window.location?.origin
        ? `${window.location.origin}/api`
        : 'http://127.0.0.1:5000/api';

interface ArtistRef {
    id?: null | string;
    name: string;
}

interface SearchExtraPagesEntry {
    continuation?: null | string;
    items: any[];
    key: string;
}

interface SearchFilteredResponse {
    continuation: null | string;
    items: any[];
}

interface SearchSummaryResponse {
    summaries: SearchSummaryShelf[];
    topResult: any;
}

const MAX_SEARCH_SCROLL_ENTRIES = 50;
const MAX_SEARCH_EXTRA_PAGES_ENTRIES = 20;
const searchScrollCache = new Map<string, number>();
const searchExtraPagesCache = new Map<string, SearchExtraPagesEntry>();

function findSearchScrollViewport(container: HTMLElement | null): HTMLElement | null {
    if (!container) return null;
    const osViewport = container.closest('[data-overlayscrollbars-viewport]');
    if (osViewport instanceof HTMLElement) {
        return osViewport;
    }
    let parent: HTMLElement | null = container.parentElement;
    while (parent) {
        const cs = getComputedStyle(parent);
        if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
            return parent;
        }
        parent = parent.parentElement;
    }
    return null;
}

function getShelfCategoryFilter(lowerTitle: string): FilterKey | null {
    if (lowerTitle.includes('song')) return 'songs';
    if (lowerTitle.includes('album')) return 'albums';
    if (lowerTitle.includes('artist')) return 'artists';
    if (lowerTitle.includes('community')) return 'community_playlists';
    if (lowerTitle.includes('featured')) return 'featured_playlists';
    if (lowerTitle.includes('playlist')) return 'community_playlists';
    return null;
}

function handleCardKeyDown(e: ReactKeyboardEvent<HTMLElement>, action: () => void) {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        action();
    }
}

function resolveSearchThumb(item: any): null | string {
    if (!item) return null;
    return (
        upgradeThumbnailUrl(item.thumbnail) ||
        item.thumbnail ||
        (item.id && item.type === 'song' ? `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg` : null)
    );
}

function scrollSearchContainerToTop(container: HTMLElement | null) {
    if (!container) return;
    const osViewport = container.closest('[data-overlayscrollbars-viewport]');
    if (osViewport instanceof HTMLElement) {
        osViewport.scrollTop = 0;
    }
    let parent: HTMLElement | null = container.parentElement;
    while (parent) {
        if (parent.scrollTop > 0) {
            parent.scrollTop = 0;
        }
        parent = parent.parentElement;
    }
}

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T, maxSize: number) {
    if (map.has(key)) {
        map.delete(key);
    }
    map.set(key, value);
    if (map.size > maxSize) {
        const oldest = map.keys().next().value;
        if (oldest !== undefined) {
            map.delete(oldest);
        }
    }
}

const CutoutPlayIcon = () => {
    const maskId = `ox-search-cutout-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
    return (
        <svg aria-hidden="true" className={styles.cardPlaySvg} viewBox="0 0 32 32">
            <defs>
                <mask id={maskId}>
                    <rect fill="white" height="32" width="32" />
                    <path
                        d="M12.4 10.2C12.4 9.5 13.18 9.08 13.76 9.46L22.55 15.26C23.08 15.61 23.08 16.39 22.55 16.74L13.76 22.54C13.18 22.92 12.4 22.5 12.4 21.8Z"
                        fill="black"
                    />
                </mask>
            </defs>
            <circle cx="16" cy="16" fill="currentColor" mask={`url(#${maskId})`} r="15" />
        </svg>
    );
};

export const OxSearchView = () => {
    const { t } = useTranslation();
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();
    const navigationType = useNavigationType();
    const queryClient = useQueryClient();
    const player = usePlayer();
    const currentSong = usePlayerSong();
    const playerStatus = usePlayerStatus();
    const isOnline = useIsOnline();
    const isPlaybackPaused = playerStatus !== PlayerStatus.PLAYING;
    const containerRef = useRef<HTMLDivElement>(null);
    const pendingRestoreKeyRef = useRef<null | string>(null);

    const query = searchParams.get('query') || '';
    const trimmedQuery = query.trim();
    const rawFilterParam = searchParams.get('filter');
    const activeFilter = normalizeSearchFilter(rawFilterParam);
    const filterCacheKey = `${trimmedQuery}::${activeFilter}`;

    const saveCurrentScroll = useCallback(() => {
        if (!trimmedQuery) return;
        const viewport = findSearchScrollViewport(containerRef.current);
        if (!viewport) return;
        if (pendingRestoreKeyRef.current === filterCacheKey) return;
        setBoundedCache(
            searchScrollCache,
            filterCacheKey,
            Math.max(0, viewport.scrollTop),
            MAX_SEARCH_SCROLL_ENTRIES,
        );
    }, [filterCacheKey, trimmedQuery]);

    // Strip removed filters (such as legacy ?filter=videos) from the URL cleanly.
    useEffect(() => {
        if (rawFilterParam && rawFilterParam !== activeFilter) {
            const next = new URLSearchParams(searchParams);
            next.delete('filter');
            setSearchParams(next, { replace: true });
        }
    }, [activeFilter, rawFilterParam, searchParams, setSearchParams]);

    // Continuously record scroll position for the active query + filter so Back restores it accurately.
    useEffect(() => {
        if (!trimmedQuery) return undefined;
        let disposed = false;
        let rafId = 0;
        let attachAttempts = 0;
        let attachedViewport: HTMLElement | null = null;

        const onScroll = () => {
            if (!attachedViewport || pendingRestoreKeyRef.current === filterCacheKey) return;
            setBoundedCache(
                searchScrollCache,
                filterCacheKey,
                Math.max(0, attachedViewport.scrollTop),
                MAX_SEARCH_SCROLL_ENTRIES,
            );
        };

        const attach = () => {
            if (disposed) return;
            const viewport = findSearchScrollViewport(containerRef.current);
            if (!viewport) {
                if (attachAttempts < 60) {
                    attachAttempts += 1;
                    rafId = requestAnimationFrame(attach);
                }
                return;
            }
            attachedViewport = viewport;
            viewport.addEventListener('scroll', onScroll, { passive: true });
        };

        attach();
        return () => {
            disposed = true;
            if (rafId) cancelAnimationFrame(rafId);
            attachedViewport?.removeEventListener('scroll', onScroll);
        };
    }, [filterCacheKey, trimmedQuery]);

    // Synced favorites set backed by ox_user_favorites (legacy fallback) + live controller event.
    const [favIds, setFavIds] = useState<Set<string>>(
        () => new Set(getOxFavoriteSongsList().map((s) => s.id)),
    );

    useEffect(() => {
        const refreshFavorites = () => {
            setFavIds(new Set(getOxFavoriteSongsList().map((s) => s.id)));
        };
        window.addEventListener('ox:favorites-updated', refreshFavorites);
        window.addEventListener('storage', refreshFavorites);
        return () => {
            window.removeEventListener('ox:favorites-updated', refreshFavorites);
            window.removeEventListener('storage', refreshFavorites);
        };
    }, []);

    const handleToggleFavorite = useCallback(
        (song: any) => {
            if (!song?.id) return;
            const oxSong = mapOxSongToSong(song as OxSongItem, 0);
            toggleOxFavoriteSong(oxSong);
            setFavIds(new Set(getOxFavoriteSongsList().map((s) => s.id)));
            queryClient.invalidateQueries({ queryKey: ['favorites'] });
            queryClient.invalidateQueries({ queryKey: ['songs', 'favorite'] });
        },
        [queryClient],
    );

    const handlePlaySong = useCallback(
        (song: any) => {
            if (!song?.id) return;
            if (currentSong?.id === song.id) {
                player.mediaSeekToTimestamp(0);
                player.mediaPlay();
                return;
            }
            const oxSong = mapOxSongToSong(song as OxSongItem, 0);
            cacheOxSongs([oxSong]);
            player.addToQueueByData([oxSong], Play.NOW, oxSong.id, undefined, undefined, {
                contextId: oxSong.id,
                contextName: oxSong.name,
                seedSongId: oxSong.id,
                type: 'song',
            });
        },
        [currentSong?.id, player],
    );

    const handlePlayCollection = useCallback(
        (itemType: LibraryItem, id: string) => {
            if (!id) return;
            player.addToQueueByFetch(OX_CATALOG_SERVER_ID, [id], itemType, Play.NOW);
        },
        [player],
    );

    const openArtist = useCallback(
        (artist: ArtistRef, thumbnail?: null | string) => {
            const targetId = artist.id || (artist.name ? `artist_${artist.name}` : '');
            if (!targetId) return;
            const normalizedName = artist.name?.trim().toLowerCase() || '';
            if (
                !targetId.startsWith('UC') &&
                (!normalizedName ||
                    /^(?:unknown artist|various artists|album|artist)$/.test(normalizedName))
            ) {
                return;
            }
            saveCurrentScroll();
            prefetchOxArtistPage(targetId, artist.name);
            navigate(
                generatePath(AppRoute.LIBRARY_ALBUM_ARTISTS_DETAIL, {
                    albumArtistId: targetId,
                }),
                {
                    state: {
                        item: mapOxArtistToAlbumArtist({
                            id: targetId,
                            thumbnail: thumbnail || null,
                            title: artist.name,
                            type: 'artist',
                        } as OxArtistItem),
                    },
                },
            );
        },
        [navigate, saveCurrentScroll],
    );

    const openAlbum = useCallback(
        (albumItem: any) => {
            const albumId = albumItem?.id || albumItem?.browseId;
            if (!albumId) {
                if (albumItem?.title || albumItem?.name) {
                    saveCurrentScroll();
                    navigate(
                        `/search?query=${encodeURIComponent(albumItem.title || albumItem.name)}&filter=albums`,
                    );
                }
                return;
            }
            const thumb = resolveSearchThumb(albumItem);
            const normalized: OxAlbumItem = {
                artists: albumItem.artists,
                browseId: albumId,
                explicit: Boolean(albumItem.explicit),
                id: albumId,
                playlistId: albumItem.playlistId || albumId,
                thumbnail: thumb,
                title: albumItem.title || albumItem.name || 'Album',
                type: 'album',
                year: albumItem.year ? Number(albumItem.year) || null : null,
            };
            saveCurrentScroll();
            prefetchOxAlbumPage(albumId, thumb);
            navigate(generatePath(AppRoute.LIBRARY_ALBUMS_DETAIL, { albumId }), {
                state: { item: mapOxAlbumToAlbum(normalized) },
            });
        },
        [navigate, saveCurrentScroll],
    );

    const openSongAlbum = useCallback(
        (song: any) => {
            const albumId = song?.album?.id;
            const albumName = song?.album?.name?.trim();
            if (albumId && !albumId.startsWith('album_')) {
                openAlbum({
                    artists: song.artists,
                    explicit: song.explicit,
                    id: albumId,
                    thumbnail: resolveSearchThumb(song),
                    title: albumName || song.title,
                });
                return;
            }
            if (albumName && song?.id) {
                openAlbum({
                    artists: song.artists,
                    explicit: song.explicit,
                    id: `album_${song.id}`,
                    thumbnail: resolveSearchThumb(song),
                    title: albumName,
                });
            }
        },
        [openAlbum],
    );

    const openPlaylist = useCallback(
        (pl: any) => {
            if (!pl?.id) return;
            const thumb = resolveSearchThumb(pl);
            saveCurrentScroll();
            prefetchOxPlaylistPage(pl.id, thumb);
            navigate(generatePath(AppRoute.PLAYLISTS_DETAIL_SONGS, { playlistId: pl.id }), {
                state: {
                    item: mapOxPlaylistToPlaylist({
                        author: pl.author || null,
                        id: pl.id,
                        songCountText: pl.songCountText || null,
                        thumbnail: thumb,
                        title: pl.title || 'Playlist',
                        type: 'playlist',
                    } as OxPlaylistItem),
                },
            });
        },
        [navigate, saveCurrentScroll],
    );

    const openSongContextMenu = useCallback((e: ReactMouseEvent, song: any) => {
        e.preventDefault();
        e.stopPropagation();
        if (!song?.id) return;
        const oxSong = mapOxSongToSong(song as OxSongItem, 0);
        cacheOxSongs([oxSong]);
        ContextMenuController.call({
            cmd: { items: [oxSong], type: LibraryItem.SONG },
            event: e,
        });
    }, []);

    const openAlbumContextMenu = useCallback((e: ReactMouseEvent, albumItem: any) => {
        e.preventDefault();
        e.stopPropagation();
        const albumId = albumItem?.id || albumItem?.browseId;
        if (!albumId) return;
        const mapped = mapOxAlbumToAlbum({
            ...(albumItem as OxAlbumItem),
            browseId: albumId,
            id: albumId,
            title: albumItem.title || albumItem.name || 'Album',
        });
        ContextMenuController.call({
            cmd: { items: [mapped], type: LibraryItem.ALBUM },
            event: e,
        });
    }, []);

    const openArtistContextMenu = useCallback((e: ReactMouseEvent, artistItem: any) => {
        e.preventDefault();
        e.stopPropagation();
        if (!artistItem?.id) return;
        const mapped = mapOxArtistToAlbumArtist(artistItem as OxArtistItem);
        ContextMenuController.call({
            cmd: { items: [mapped], type: LibraryItem.ALBUM_ARTIST },
            event: e,
        });
    }, []);

    const openPlaylistContextMenu = useCallback((e: ReactMouseEvent, pl: any) => {
        e.preventDefault();
        e.stopPropagation();
        if (!pl?.id) return;
        const mapped = mapOxPlaylistToPlaylist(pl as OxPlaylistItem);
        ContextMenuController.call({
            cmd: { items: [mapped], type: LibraryItem.PLAYLIST },
            event: e,
        });
    }, []);

    const handleFilterChange = (filterId: FilterKey) => {
        saveCurrentScroll();
        const next = new URLSearchParams(searchParams);
        if (filterId === 'all') {
            next.delete('filter');
        } else {
            next.set('filter', filterId);
        }
        setSearchParams(next);
    };

    // Query 1: All Results (Summary)
    const summaryQuery = useQuery<SearchSummaryResponse>({
        enabled: isOnline && Boolean(trimmedQuery && activeFilter === 'all'),
        queryFn: async ({ signal }) => {
            const res = await axios.get<SearchSummaryResponse>(`${OX_API_BASE}/search/summary`, {
                params: { q: trimmedQuery },
                signal,
            });
            return res.data;
        },
        queryKey: ['ox-search-summary', trimmedQuery],
        staleTime: 60000,
    });

    // Query 2: Filtered Results (keep base items derived from query data and cache extra pages so Back/Forward never wipes loaded rows)
    const [extraPagesState, setExtraPagesState] = useState<SearchExtraPagesEntry>(() =>
        navigationType === 'POP'
            ? (searchExtraPagesCache.get(filterCacheKey) ?? { items: [], key: '' })
            : { items: [], key: '' },
    );
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [loadMoreError, setLoadMoreError] = useState(false);
    const loadingMoreRef = useRef(false);
    const failedContinuationRef = useRef<null | string>(null);

    const effectiveExtraPages = useMemo<SearchExtraPagesEntry>(() => {
        if (extraPagesState.key === filterCacheKey) {
            return extraPagesState;
        }
        if (navigationType === 'POP') {
            return searchExtraPagesCache.get(filterCacheKey) ?? extraPagesState;
        }
        return extraPagesState;
    }, [extraPagesState, filterCacheKey, navigationType]);

    const filteredQuery = useQuery<SearchFilteredResponse>({
        enabled: isOnline && Boolean(trimmedQuery && activeFilter !== 'all'),
        queryFn: async ({ signal }) => {
            const res = await axios.get<SearchFilteredResponse>(`${OX_API_BASE}/search`, {
                params: { filter: activeFilter, q: trimmedQuery },
                signal,
            });
            return res.data;
        },
        queryKey: ['ox-search-filtered', trimmedQuery, activeFilter],
        staleTime: 60000,
    });

    const { continuation: filteredContinuation, items: filteredItems } = useMemo(
        () =>
            deriveSearchFilteredState(
                filteredQuery.data,
                effectiveExtraPages,
                filterCacheKey,
                isNonVideoSearchItem,
            ),
        [effectiveExtraPages, filterCacheKey, filteredQuery.data],
    );

    const sanitizedAll = useMemo(() => {
        if (!summaryQuery.data) {
            return { companionSongs: [], summaries: [], topResult: null };
        }
        return sanitizeSearchSummaries(
            summaryQuery.data.summaries || [],
            summaryQuery.data.topResult,
        );
    }, [summaryQuery.data]);

    // Preload top OX Artist pages cleanly
    useEffect(() => {
        const topArtistIds = new Set<string>();
        const artists: { id: string; title: string }[] = [];

        if (activeFilter === 'all') {
            if (sanitizedAll.topResult?.type === 'artist' && sanitizedAll.topResult.id) {
                topArtistIds.add(sanitizedAll.topResult.id);
                artists.push({
                    id: sanitizedAll.topResult.id,
                    title: sanitizedAll.topResult.title,
                });
            }
            for (const shelf of sanitizedAll.summaries) {
                for (const item of shelf.items) {
                    if (item.type === 'artist' && item.id && !topArtistIds.has(item.id)) {
                        topArtistIds.add(item.id);
                        artists.push({ id: item.id, title: item.title });
                        if (artists.length >= 6) break;
                    }
                }
                if (artists.length >= 6) break;
            }
        } else if (activeFilter === 'artists') {
            for (const item of filteredItems.slice(0, 6)) {
                if (item.id) {
                    artists.push({ id: item.id, title: item.title });
                }
            }
        }

        for (const artist of artists) {
            prefetchOxArtistPage(artist.id, artist.title);
        }
    }, [activeFilter, filteredItems, sanitizedAll]);

    const activeFilterKeyRef = useRef(filterCacheKey);
    activeFilterKeyRef.current = filterCacheKey;
    const loadMoreAbortRef = useRef<AbortController | null>(null);

    useEffect(() => {
        loadMoreAbortRef.current?.abort();
        loadMoreAbortRef.current = null;
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
        setLoadMoreError(false);
        failedContinuationRef.current = null;
    }, [filterCacheKey]);

    const handleLoadMore = useCallback(
        async (isManualRetry = false) => {
            if (!filteredContinuation || loadingMoreRef.current) return;
            if (!isManualRetry && failedContinuationRef.current === filteredContinuation) return;
            if (isManualRetry) {
                failedContinuationRef.current = null;
                setLoadMoreError(false);
            }
            const requestKey = filterCacheKey;
            const requestContinuation = filteredContinuation;
            const controller = new AbortController();
            loadMoreAbortRef.current?.abort();
            loadMoreAbortRef.current = controller;
            loadingMoreRef.current = true;
            setIsLoadingMore(true);
            try {
                const res = await axios.get<SearchFilteredResponse>(`${OX_API_BASE}/search`, {
                    params: {
                        continuation: requestContinuation,
                        filter: activeFilter,
                        q: trimmedQuery,
                    },
                    signal: controller.signal,
                });
                if (controller.signal.aborted || activeFilterKeyRef.current !== requestKey) {
                    return;
                }
                const newItems = (res.data?.items || []).filter(isNonVideoSearchItem);
                setExtraPagesState((prev) => {
                    const base =
                        prev.key === requestKey
                            ? prev
                            : (searchExtraPagesCache.get(requestKey) ?? {
                                  items: [],
                                  key: requestKey,
                              });
                    const prevItems = base.key === requestKey ? base.items : [];
                    const existingIds = new Set(prevItems.map((i) => i.id));
                    const unique = newItems.filter((item) => !existingIds.has(item.id));
                    const nextEntry: SearchExtraPagesEntry = {
                        continuation: res.data?.continuation || null,
                        items: [...prevItems, ...unique],
                        key: requestKey,
                    };
                    setBoundedCache(
                        searchExtraPagesCache,
                        requestKey,
                        nextEntry,
                        MAX_SEARCH_EXTRA_PAGES_ENTRIES,
                    );
                    return nextEntry;
                });
                failedContinuationRef.current = null;
                setLoadMoreError(false);
            } catch {
                if (controller.signal.aborted || activeFilterKeyRef.current !== requestKey) {
                    return;
                }
                // Keep existing items on pagination error and stop auto-retry loop for this token.
                failedContinuationRef.current = requestContinuation;
                setLoadMoreError(true);
            } finally {
                if (loadMoreAbortRef.current === controller) {
                    loadMoreAbortRef.current = null;
                    loadingMoreRef.current = false;
                    setIsLoadingMore(false);
                }
            }
        },
        [activeFilter, filterCacheKey, filteredContinuation, trimmedQuery],
    );

    const localLibraryQuery = useQuery({
        enabled: !isOnline && Boolean(trimmedQuery),
        networkMode: 'always',
        queryFn: fetchOxLocalLibrary,
        queryKey: ['ox-local-library'],
        refetchOnWindowFocus: false,
        staleTime: 1000 * 30,
    });

    const offlineMatchedSongs = useMemo(() => {
        if (isOnline || !trimmedQuery) return [];
        const needle = trimmedQuery.toLowerCase();
        const seen = new Set<string>();
        const matches: any[] = [];
        const candidates = [
            ...(localLibraryQuery.data?.entries || []).map((entry) => entry.song),
            ...getOxFavoriteSongsList(),
            ...getOxUserPlaylistsList().flatMap((pl) => getStoredPlaylistSongs(pl.id)),
        ];
        for (const song of candidates) {
            if (!song?.id || seen.has(song.id)) continue;
            const hay =
                `${song.name || ''} ${song.artistName || ''} ${song.album || ''}`.toLowerCase();
            if (!hay.includes(needle)) continue;
            seen.add(song.id);
            matches.push(song);
        }
        // Keep playable local tracks above online-only cached matches
        matches.sort((a, b) => Number(isLocalSongId(b.id)) - Number(isLocalSongId(a.id)));
        return matches;
    }, [isOnline, localLibraryQuery.data?.entries, trimmedQuery]);

    const isLoading = activeFilter === 'all' ? summaryQuery.isLoading : filteredQuery.isLoading;

    // Reset to top on new searches/tab switches, or restore saved scroll offset when returning via Back/Forward.
    useEffect(() => {
        if (!trimmedQuery) {
            pendingRestoreKeyRef.current = null;
            return undefined;
        }
        if (navigationType !== 'POP') {
            pendingRestoreKeyRef.current = null;
            const rafId = requestAnimationFrame(() => {
                scrollSearchContainerToTop(containerRef.current);
            });
            return () => cancelAnimationFrame(rafId);
        }

        const targetTop = searchScrollCache.get(filterCacheKey) ?? 0;
        if (targetTop <= 0) {
            pendingRestoreKeyRef.current = null;
            return undefined;
        }

        pendingRestoreKeyRef.current = filterCacheKey;
        if (isLoading) {
            return undefined;
        }

        let disposed = false;
        let rafId = 0;
        let attempts = 0;
        let attachedViewport: HTMLElement | null = null;
        const maxAttempts = 40;

        const cancelRestore = () => {
            disposed = true;
            if (rafId) cancelAnimationFrame(rafId);
            if (pendingRestoreKeyRef.current === filterCacheKey) {
                pendingRestoreKeyRef.current = null;
            }
            if (attachedViewport) {
                attachedViewport.removeEventListener('wheel', cancelRestore);
                attachedViewport.removeEventListener('touchstart', cancelRestore);
                attachedViewport.removeEventListener('pointerdown', cancelRestore);
                attachedViewport.removeEventListener('keydown', cancelRestore);
            }
        };

        const apply = () => {
            if (disposed) return;
            const viewport = findSearchScrollViewport(containerRef.current);
            if (viewport && viewport !== attachedViewport) {
                attachedViewport = viewport;
                viewport.addEventListener('wheel', cancelRestore, { passive: true });
                viewport.addEventListener('touchstart', cancelRestore, { passive: true });
                viewport.addEventListener('pointerdown', cancelRestore, { passive: true });
                viewport.addEventListener('keydown', cancelRestore, { passive: true });
            }
            if (viewport) {
                const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
                viewport.scrollTop = Math.min(targetTop, maxScroll);
                if (maxScroll >= targetTop - 2 && Math.abs(viewport.scrollTop - targetTop) <= 2) {
                    cancelRestore();
                    return;
                }
            }
            attempts += 1;
            if (attempts >= maxAttempts) {
                cancelRestore();
                return;
            }
            rafId = requestAnimationFrame(apply);
        };

        rafId = requestAnimationFrame(apply);
        return () => {
            cancelRestore();
        };
    }, [filterCacheKey, isLoading, navigationType, trimmedQuery]);

    if (!trimmedQuery) {
        return (
            <div className={styles.container} ref={containerRef}>
                <div className={styles.emptyState}>
                    <Icon icon="search" size="2xl" />
                    <h2 className={styles.emptyStateTitle}>
                        {t('page.search.emptyTitle', { defaultValue: 'Search' })}
                    </h2>
                    <p className={styles.emptyStateSubtitle}>
                        {isOnline
                            ? t('page.search.emptyPromptNoVideos', {
                                  defaultValue:
                                      'Use the search bar above to find songs, albums, artists, and playlists.',
                              })
                            : 'Offline - search plays from your local library, favorites, and playlists.'}
                    </p>
                </div>
            </div>
        );
    }

    const hasLoadedOnlineResults =
        activeFilter === 'all' ? Boolean(summaryQuery.data) : Boolean(filteredQuery.data);

    if (!isOnline && !hasLoadedOnlineResults) {
        return (
            <div className={styles.container} ref={containerRef}>
                <div className={styles.filterBar}>
                    <span className={`${styles.filterTab} ${styles.filterTabActive}`}>
                        <Icon icon="wifiOff" size={13} /> Offline - showing local results only
                    </span>
                </div>
                {offlineMatchedSongs.length === 0 ? (
                    <OxEmptyState
                        description="Connect to search online music."
                        icon="wifiOff"
                        title="No local matches"
                    />
                ) : (
                    <div>
                        {offlineMatchedSongs.map((song, idx) => (
                            <OxSongRow
                                isFavorite={favIds.has(song.id)}
                                isPaused={isPlaybackPaused}
                                isPlaying={currentSong?.id === song.id}
                                key={`${song.id}_${idx}`}
                                onContextMenu={(e) => {
                                    e.preventDefault();
                                    ContextMenuController.call({
                                        cmd: { items: [song], type: LibraryItem.SONG },
                                        event: e,
                                    });
                                }}
                                onOpenAlbum={openSongAlbum}
                                onOpenArtist={(artistId, artistName) => {
                                    if (!artistName) return;
                                    openArtist({ id: artistId, name: artistName });
                                }}
                                onPlay={() => {
                                    if (currentSong?.id === song.id) {
                                        player.mediaSeekToTimestamp(0);
                                        player.mediaPlay();
                                        return;
                                    }
                                    player.addToQueueByData(
                                        offlineMatchedSongs,
                                        Play.NOW,
                                        song.id,
                                        undefined,
                                        undefined,
                                        {
                                            contextId: `offline-search:${trimmedQuery}`,
                                            contextName: `Search: ${trimmedQuery}`,
                                            type: 'collection',
                                        },
                                    );
                                }}
                                onToggleFavorite={() => toggleOxFavoriteSong(song)}
                                song={song}
                            />
                        ))}
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className={styles.container} ref={containerRef}>
            {/* Filter Tabs Row (Videos intentionally excluded from Search) */}
            <div className={styles.filterBar} role="tablist">
                {!isOnline && (
                    <span className={`${styles.filterTab} ${styles.filterTabActive}`}>
                        <Icon icon="wifiOff" size={13} /> Offline - showing cached results
                    </span>
                )}
                {SEARCH_FILTER_OPTIONS.map((opt) => (
                    <button
                        aria-selected={activeFilter === opt.id}
                        className={`${styles.filterTab} ${activeFilter === opt.id ? styles.filterTabActive : ''}`}
                        key={opt.id}
                        onClick={() => handleFilterChange(opt.id)}
                        role="tab"
                        type="button"
                    >
                        {opt.label}
                    </button>
                ))}
            </div>

            <PageLoadTransition
                isLoading={isLoading}
                loader={<CenteredLoader className={styles.loadingWrap} variant="page" />}
                variant="page"
            >
                {activeFilter === 'all' && (
                    <AllResultsView
                        companionSongs={sanitizedAll.companionSongs}
                        currentSongId={currentSong?.id}
                        favIds={favIds}
                        isPlaybackPaused={isPlaybackPaused}
                        onMoreClick={handleFilterChange}
                        onOpenAlbum={openAlbum}
                        onOpenAlbumMenu={openAlbumContextMenu}
                        onOpenArtist={openArtist}
                        onOpenArtistMenu={openArtistContextMenu}
                        onOpenPlaylist={openPlaylist}
                        onOpenPlaylistMenu={openPlaylistContextMenu}
                        onOpenSongAlbum={openSongAlbum}
                        onOpenSongMenu={openSongContextMenu}
                        onPlayCollection={handlePlayCollection}
                        onPlaySong={handlePlaySong}
                        onToggleFav={handleToggleFavorite}
                        summaries={sanitizedAll.summaries}
                        topResult={sanitizedAll.topResult}
                    />
                )}

                {activeFilter !== 'all' && (
                    <FilteredResultsView
                        activeFilter={activeFilter}
                        continuation={filteredContinuation}
                        currentSongId={currentSong?.id}
                        favIds={favIds}
                        isLoadingMore={isLoadingMore}
                        isPlaybackPaused={isPlaybackPaused}
                        items={filteredItems}
                        loadMoreError={loadMoreError}
                        onLoadMore={handleLoadMore}
                        onOpenAlbum={openAlbum}
                        onOpenAlbumMenu={openAlbumContextMenu}
                        onOpenArtist={openArtist}
                        onOpenArtistMenu={openArtistContextMenu}
                        onOpenPlaylist={openPlaylist}
                        onOpenPlaylistMenu={openPlaylistContextMenu}
                        onOpenSongAlbum={openSongAlbum}
                        onOpenSongMenu={openSongContextMenu}
                        onPlayCollection={handlePlayCollection}
                        onPlaySong={handlePlaySong}
                        onToggleFav={handleToggleFavorite}
                        pendingRestoreKeyRef={pendingRestoreKeyRef}
                        scrollKey={filterCacheKey}
                    />
                )}
            </PageLoadTransition>
        </div>
    );
};

interface InlineArtistLinksProps {
    artists?: ArtistRef[];
    fallbackThumb?: null | string;
    onOpenArtist: (artist: ArtistRef, thumbnail?: null | string) => void;
}

const InlineArtistLinks = ({ artists, fallbackThumb, onOpenArtist }: InlineArtistLinksProps) => {
    if (!artists || artists.length === 0) return null;

    return (
        <span className={styles.songArtists}>
            {artists.map((artist, idx) => (
                <span key={`${artist.id || artist.name}-${idx}`}>
                    {idx > 0 && ', '}
                    <button
                        className={styles.inlineLink}
                        onClick={(e) => {
                            e.stopPropagation();
                            onOpenArtist(artist, fallbackThumb);
                        }}
                        onMouseEnter={() => {
                            if (artist.id && !artist.id.startsWith('artist_')) {
                                prefetchOxArtistPage(artist.id, artist.name);
                            }
                        }}
                        type="button"
                    >
                        {artist.name}
                    </button>
                </span>
            ))}
        </span>
    );
};

interface AllResultsViewProps {
    companionSongs: any[];
    currentSongId?: string;
    favIds: Set<string>;
    isPlaybackPaused: boolean;
    onMoreClick: (filter: FilterKey) => void;
    onOpenAlbum: (album: any) => void;
    onOpenAlbumMenu: (e: ReactMouseEvent, album: any) => void;
    onOpenArtist: (artist: ArtistRef, thumbnail?: null | string) => void;
    onOpenArtistMenu: (e: ReactMouseEvent, artist: any) => void;
    onOpenPlaylist: (pl: any) => void;
    onOpenPlaylistMenu: (e: ReactMouseEvent, pl: any) => void;
    onOpenSongAlbum: (song: any) => void;
    onOpenSongMenu: (e: ReactMouseEvent, song: any) => void;
    onPlayCollection: (itemType: LibraryItem, id: string) => void;
    onPlaySong: (song: any) => void;
    onToggleFav: (song: any) => void;
    summaries: SearchSummaryShelf[];
    topResult: any;
}

const AllResultsView = ({
    companionSongs,
    currentSongId,
    favIds,
    isPlaybackPaused,
    onMoreClick,
    onOpenAlbum,
    onOpenAlbumMenu,
    onOpenArtist,
    onOpenArtistMenu,
    onOpenPlaylist,
    onOpenPlaylistMenu,
    onOpenSongAlbum,
    onOpenSongMenu,
    onPlayCollection,
    onPlaySong,
    onToggleFav,
    summaries,
    topResult,
}: AllResultsViewProps) => {
    const resolvedTopArtistThumb = useOxArtistCover(
        topResult?.type === 'artist' ? topResult : null,
    );

    const visibleShelves = summaries.filter(
        (shelf) => !shelf.title.toLowerCase().includes('top') && shelf.items.length > 0,
    );

    if (!topResult && visibleShelves.length === 0) {
        return (
            <div className={styles.emptyState}>
                <Icon icon="search" size="2xl" />
                <h2 className={styles.emptyStateTitle}>No results found</h2>
                <p className={styles.emptyStateSubtitle}>
                    Try another spelling or search for a different song, artist, album, or playlist.
                </p>
            </div>
        );
    }

    const handleTopResultOpen = () => {
        if (!topResult) return;
        if (topResult.type === 'song') {
            onPlaySong(topResult);
        } else if (topResult.type === 'artist') {
            onOpenArtist(
                { id: topResult.id, name: topResult.title },
                resolvedTopArtistThumb || resolveSearchThumb(topResult),
            );
        } else if (topResult.type === 'album') {
            onOpenAlbum(topResult);
        } else if (topResult.type === 'playlist') {
            onOpenPlaylist(topResult);
        }
    };

    const handleTopResultContextMenu = (e: ReactMouseEvent) => {
        if (!topResult) return;
        if (topResult.type === 'song') onOpenSongMenu(e, topResult);
        else if (topResult.type === 'artist') onOpenArtistMenu(e, topResult);
        else if (topResult.type === 'album') onOpenAlbumMenu(e, topResult);
        else if (topResult.type === 'playlist') onOpenPlaylistMenu(e, topResult);
    };

    const topArtwork =
        topResult?.type === 'artist'
            ? resolvedTopArtistThumb || resolveSearchThumb(topResult)
            : resolveSearchThumb(topResult);
    const hasCompanions = companionSongs.length > 0;
    const isTopArtist = topResult?.type === 'artist';

    return (
        <>
            {/* Top Result + Companion Songs */}
            {topResult && (
                <section className={styles.section}>
                    <div className={styles.sectionHeader}>
                        <h2 className={styles.sectionTitle}>Top result</h2>
                    </div>

                    <div
                        className={`${styles.topResultLayout} ${!hasCompanions ? styles.topResultLayoutSolo : ''}`}
                    >
                        <div className={styles.topResultColumn}>
                            {isTopArtist ? (
                                <div
                                    className={styles.topResultArtist}
                                    onClick={handleTopResultOpen}
                                    onContextMenu={handleTopResultContextMenu}
                                    onKeyDown={(e) => handleCardKeyDown(e, handleTopResultOpen)}
                                    onMouseEnter={() => {
                                        if (topResult.id) {
                                            prefetchOxArtistPage(topResult.id, topResult.title);
                                        }
                                    }}
                                    role="button"
                                    tabIndex={0}
                                >
                                    <div className={styles.topResultArtistWrap}>
                                        {topArtwork ? (
                                            <SmartCoverImg
                                                alt={topResult.title}
                                                className={styles.topResultArtwork}
                                                src={topArtwork}
                                            />
                                        ) : (
                                            <div className={styles.artworkFallbackBox}>
                                                <Icon icon="user" size="xl" />
                                            </div>
                                        )}
                                        <span
                                            aria-hidden="true"
                                            className={styles.topResultArtistDim}
                                        />
                                    </div>
                                    <div className={styles.topResultArtistText}>
                                        <h3 className={styles.topResultArtistName}>
                                            {topResult.title}
                                        </h3>
                                        <span className={styles.topResultArtistRole}>Artist</span>
                                    </div>
                                </div>
                            ) : (
                                <div
                                    className={`${styles.topResultCard} ${!hasCompanions ? styles.topResultCardSolo : ''}`}
                                    onClick={handleTopResultOpen}
                                    onContextMenu={handleTopResultContextMenu}
                                    onKeyDown={(e) => handleCardKeyDown(e, handleTopResultOpen)}
                                    onMouseEnter={() => {
                                        if (topResult.type === 'album') {
                                            prefetchOxAlbumPage(
                                                topResult.id || topResult.browseId,
                                                topArtwork,
                                            );
                                        } else if (topResult.type === 'playlist') {
                                            prefetchOxPlaylistPage(topResult.id, topArtwork);
                                        }
                                    }}
                                    role="button"
                                    tabIndex={0}
                                >
                                    <div className={styles.topResultArtworkWrap}>
                                        {topArtwork ? (
                                            <SmartCoverImg
                                                alt={topResult.title}
                                                className={styles.topResultArtwork}
                                                src={topArtwork}
                                            />
                                        ) : (
                                            <div className={styles.artworkFallbackBox}>
                                                <Icon icon="disc" size="lg" />
                                            </div>
                                        )}
                                    </div>

                                    <div className={styles.topResultBody}>
                                        <h3 className={styles.topResultTitle}>{topResult.title}</h3>
                                        <div className={styles.topResultMeta}>
                                            <span className={styles.typeLabel}>
                                                {topResult.type}
                                            </span>
                                            {topResult.explicit && (
                                                <ExplicitIndicator
                                                    explicitStatus={ExplicitStatus.EXPLICIT}
                                                    size="sm"
                                                    withSpace={false}
                                                />
                                            )}
                                            {Array.isArray(topResult.artists) &&
                                                topResult.artists.length > 0 && (
                                                    <>
                                                        <span className={styles.metaDot}>-</span>
                                                        <InlineArtistLinks
                                                            artists={topResult.artists}
                                                            onOpenArtist={onOpenArtist}
                                                        />
                                                    </>
                                                )}
                                            {topResult.type === 'song' && topResult.album?.name && (
                                                <>
                                                    <span className={styles.metaDot}>-</span>
                                                    <button
                                                        className={styles.inlineLink}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onOpenSongAlbum(topResult);
                                                        }}
                                                        type="button"
                                                    >
                                                        {topResult.album.name}
                                                    </button>
                                                </>
                                            )}
                                            {topResult.type === 'album' && topResult.year && (
                                                <>
                                                    <span className={styles.metaDot}>-</span>
                                                    <span>{topResult.year}</span>
                                                </>
                                            )}
                                            {topResult.type === 'playlist' &&
                                                topResult.author?.name && (
                                                    <>
                                                        <span className={styles.metaDot}>-</span>
                                                        <button
                                                            className={styles.inlineLink}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onOpenArtist(topResult.author);
                                                            }}
                                                            type="button"
                                                        >
                                                            {topResult.author.name}
                                                        </button>
                                                    </>
                                                )}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {hasCompanions && (
                            <div className={styles.topResultColumn}>
                                <div className={styles.songList}>
                                    {companionSongs.slice(0, 4).map((song) => (
                                        <SongRow
                                            isCurrent={currentSongId === song.id}
                                            isFav={favIds.has(song.id)}
                                            isPaused={isPlaybackPaused}
                                            key={song.id}
                                            onContextMenu={(e) => onOpenSongMenu(e, song)}
                                            onOpenAlbum={() => onOpenSongAlbum(song)}
                                            onOpenArtist={onOpenArtist}
                                            onPlay={() => onPlaySong(song)}
                                            onToggleFav={() => onToggleFav(song)}
                                            song={song}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* Dynamic Category Shelves */}
            {visibleShelves.map((shelf) => {
                const lowerTitle = shelf.title.toLowerCase();
                const categoryFilter = getShelfCategoryFilter(lowerTitle);

                const isSongs =
                    lowerTitle.includes('song') || shelf.items.every((it) => it.type === 'song');
                const isArtists =
                    lowerTitle.includes('artist') ||
                    shelf.items.every((it) => it.type === 'artist');
                const isAlbums =
                    lowerTitle.includes('album') || shelf.items.every((it) => it.type === 'album');
                const isPlaylists =
                    lowerTitle.includes('playlist') ||
                    shelf.items.every((it) => it.type === 'playlist');

                if (isSongs) {
                    return (
                        <section className={styles.section} key={shelf.title}>
                            <div className={styles.sectionHeader}>
                                <h2 className={styles.sectionTitle}>{shelf.title}</h2>
                                {categoryFilter && (
                                    <button
                                        className={styles.showMoreBtn}
                                        onClick={() => onMoreClick(categoryFilter)}
                                        type="button"
                                    >
                                        Show more
                                    </button>
                                )}
                            </div>
                            <div className={styles.songList}>
                                {shelf.items.slice(0, 6).map((song) => (
                                    <SongRow
                                        isCurrent={currentSongId === song.id}
                                        isFav={favIds.has(song.id)}
                                        isPaused={isPlaybackPaused}
                                        key={song.id}
                                        onContextMenu={(e) => onOpenSongMenu(e, song)}
                                        onOpenAlbum={() => onOpenSongAlbum(song)}
                                        onOpenArtist={onOpenArtist}
                                        onPlay={() => onPlaySong(song)}
                                        onToggleFav={() => onToggleFav(song)}
                                        song={song}
                                    />
                                ))}
                            </div>
                        </section>
                    );
                }

                if (isArtists) {
                    return (
                        <section className={styles.section} key={shelf.title}>
                            <div className={styles.sectionHeader}>
                                <h2 className={styles.sectionTitle}>{shelf.title}</h2>
                                {categoryFilter && (
                                    <button
                                        className={styles.showMoreBtn}
                                        onClick={() => onMoreClick(categoryFilter)}
                                        type="button"
                                    >
                                        Show more
                                    </button>
                                )}
                            </div>
                            <div className={styles.shelfCardGrid}>
                                {shelf.items.slice(0, 6).map((artist) => (
                                    <SearchArtistCard
                                        artist={artist}
                                        key={artist.id}
                                        onClick={() =>
                                            onOpenArtist(
                                                { id: artist.id, name: artist.title },
                                                artist.thumbnail,
                                            )
                                        }
                                        onContextMenu={(e) => onOpenArtistMenu(e, artist)}
                                    />
                                ))}
                            </div>
                        </section>
                    );
                }

                if (isAlbums) {
                    return (
                        <section className={styles.section} key={shelf.title}>
                            <div className={styles.sectionHeader}>
                                <h2 className={styles.sectionTitle}>{shelf.title}</h2>
                                {categoryFilter && (
                                    <button
                                        className={styles.showMoreBtn}
                                        onClick={() => onMoreClick(categoryFilter)}
                                        type="button"
                                    >
                                        Show more
                                    </button>
                                )}
                            </div>
                            <div className={styles.shelfCardGrid}>
                                {shelf.items.slice(0, 6).map((album) => (
                                    <SearchAlbumCard
                                        album={album}
                                        key={album.id || album.browseId}
                                        onClick={() => onOpenAlbum(album)}
                                        onContextMenu={(e) => onOpenAlbumMenu(e, album)}
                                        onOpenArtist={onOpenArtist}
                                        onPlay={(e) => {
                                            e.stopPropagation();
                                            onPlayCollection(
                                                LibraryItem.ALBUM,
                                                album.id || album.browseId,
                                            );
                                        }}
                                    />
                                ))}
                            </div>
                        </section>
                    );
                }

                if (isPlaylists) {
                    return (
                        <section className={styles.section} key={shelf.title}>
                            <div className={styles.sectionHeader}>
                                <h2 className={styles.sectionTitle}>{shelf.title}</h2>
                                {categoryFilter && (
                                    <button
                                        className={styles.showMoreBtn}
                                        onClick={() => onMoreClick(categoryFilter)}
                                        type="button"
                                    >
                                        Show more
                                    </button>
                                )}
                            </div>
                            <div className={styles.shelfCardGrid}>
                                {shelf.items.slice(0, 6).map((pl) => (
                                    <SearchPlaylistCard
                                        key={pl.id}
                                        onClick={() => onOpenPlaylist(pl)}
                                        onContextMenu={(e) => onOpenPlaylistMenu(e, pl)}
                                        onOpenArtist={onOpenArtist}
                                        onPlay={(e) => {
                                            e.stopPropagation();
                                            onPlayCollection(LibraryItem.PLAYLIST, pl.id);
                                        }}
                                        playlist={pl}
                                    />
                                ))}
                            </div>
                        </section>
                    );
                }

                // Mixed non-video shelf fallback
                const mixedSongs = shelf.items.filter((it) => it.type === 'song');
                const mixedCards = shelf.items.filter((it) => it.type !== 'song');

                return (
                    <section className={styles.section} key={shelf.title}>
                        <div className={styles.sectionHeader}>
                            <h2 className={styles.sectionTitle}>{shelf.title}</h2>
                        </div>
                        {mixedSongs.length > 0 && (
                            <div className={styles.songList}>
                                {mixedSongs.map((song) => (
                                    <SongRow
                                        isCurrent={currentSongId === song.id}
                                        isFav={favIds.has(song.id)}
                                        isPaused={isPlaybackPaused}
                                        key={song.id}
                                        onContextMenu={(e) => onOpenSongMenu(e, song)}
                                        onOpenAlbum={() => onOpenSongAlbum(song)}
                                        onOpenArtist={onOpenArtist}
                                        onPlay={() => onPlaySong(song)}
                                        onToggleFav={() => onToggleFav(song)}
                                        song={song}
                                    />
                                ))}
                            </div>
                        )}
                        {mixedCards.length > 0 && (
                            <div className={styles.cardGrid}>
                                {mixedCards.map((it) => {
                                    if (it.type === 'artist') {
                                        return (
                                            <SearchArtistCard
                                                artist={it}
                                                key={it.id}
                                                onClick={() =>
                                                    onOpenArtist(
                                                        { id: it.id, name: it.title },
                                                        it.thumbnail,
                                                    )
                                                }
                                                onContextMenu={(e) => onOpenArtistMenu(e, it)}
                                            />
                                        );
                                    }
                                    if (it.type === 'album') {
                                        return (
                                            <SearchAlbumCard
                                                album={it}
                                                key={it.id || it.browseId}
                                                onClick={() => onOpenAlbum(it)}
                                                onContextMenu={(e) => onOpenAlbumMenu(e, it)}
                                                onOpenArtist={onOpenArtist}
                                                onPlay={(e) => {
                                                    e.stopPropagation();
                                                    onPlayCollection(
                                                        LibraryItem.ALBUM,
                                                        it.id || it.browseId,
                                                    );
                                                }}
                                            />
                                        );
                                    }
                                    return (
                                        <SearchPlaylistCard
                                            key={it.id}
                                            onClick={() => onOpenPlaylist(it)}
                                            onContextMenu={(e) => onOpenPlaylistMenu(e, it)}
                                            onOpenArtist={onOpenArtist}
                                            onPlay={(e) => {
                                                e.stopPropagation();
                                                onPlayCollection(LibraryItem.PLAYLIST, it.id);
                                            }}
                                            playlist={it}
                                        />
                                    );
                                })}
                            </div>
                        )}
                    </section>
                );
            })}
        </>
    );
};

interface FilteredResultsViewProps {
    activeFilter: FilterKey;
    continuation: null | string;
    currentSongId?: string;
    favIds: Set<string>;
    isLoadingMore: boolean;
    isPlaybackPaused: boolean;
    items: any[];
    loadMoreError: boolean;
    onLoadMore: (isManualRetry?: boolean) => void;
    onOpenAlbum: (album: any) => void;
    onOpenAlbumMenu: (e: ReactMouseEvent, album: any) => void;
    onOpenArtist: (artist: ArtistRef, thumbnail?: null | string) => void;
    onOpenArtistMenu: (e: ReactMouseEvent, artist: any) => void;
    onOpenPlaylist: (pl: any) => void;
    onOpenPlaylistMenu: (e: ReactMouseEvent, pl: any) => void;
    onOpenSongAlbum: (song: any) => void;
    onOpenSongMenu: (e: ReactMouseEvent, song: any) => void;
    onPlayCollection: (itemType: LibraryItem, id: string) => void;
    onPlaySong: (song: any) => void;
    onToggleFav: (song: any) => void;
    pendingRestoreKeyRef: React.RefObject<null | string>;
    scrollKey: string;
}

const FilteredResultsView = ({
    activeFilter,
    continuation,
    currentSongId,
    favIds,
    isLoadingMore,
    isPlaybackPaused,
    items,
    loadMoreError,
    onLoadMore,
    onOpenAlbum,
    onOpenAlbumMenu,
    onOpenArtist,
    onOpenArtistMenu,
    onOpenPlaylist,
    onOpenPlaylistMenu,
    onOpenSongAlbum,
    onOpenSongMenu,
    onPlayCollection,
    onPlaySong,
    onToggleFav,
    pendingRestoreKeyRef,
    scrollKey,
}: FilteredResultsViewProps) => {
    const sentinelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!continuation || isLoadingMore || loadMoreError) return undefined;
        let disposed = false;
        let rafId = 0;
        let restoreCheckTimer: null | ReturnType<typeof setTimeout> = null;
        let attachAttempts = 0;
        let observer: IntersectionObserver | null = null;

        const attach = () => {
            if (disposed) return;
            const sentinel = sentinelRef.current;
            if (!sentinel) return;
            const root = findSearchScrollViewport(sentinel);
            if (!root && typeof IntersectionObserver !== 'undefined') {
                if (attachAttempts < 60) {
                    attachAttempts += 1;
                    rafId = requestAnimationFrame(attach);
                }
                return;
            }
            if (typeof IntersectionObserver === 'undefined') return;
            const checkIntersection = () => {
                if (disposed) return;
                if (pendingRestoreKeyRef.current === scrollKey) {
                    if (restoreCheckTimer === null) {
                        restoreCheckTimer = setTimeout(() => {
                            restoreCheckTimer = null;
                            checkIntersection();
                        }, 120);
                    }
                    return;
                }
                const el = sentinelRef.current;
                if (!el) return;
                const elRect = el.getBoundingClientRect();
                const rootRect = root
                    ? root.getBoundingClientRect()
                    : { bottom: window.innerHeight, top: 0 };
                if (elRect.top <= rootRect.bottom + 280 && elRect.bottom >= rootRect.top - 280) {
                    onLoadMore(false);
                }
            };
            observer = new IntersectionObserver(
                (entries) => {
                    if (entries.some((entry) => entry.isIntersecting)) {
                        checkIntersection();
                    }
                },
                { root, rootMargin: '280px 0px' },
            );
            observer.observe(sentinel);
        };

        attach();
        return () => {
            disposed = true;
            if (rafId) cancelAnimationFrame(rafId);
            if (restoreCheckTimer !== null) clearTimeout(restoreCheckTimer);
            observer?.disconnect();
        };
    }, [
        continuation,
        isLoadingMore,
        items.length,
        loadMoreError,
        onLoadMore,
        pendingRestoreKeyRef,
        scrollKey,
    ]);

    if (items.length === 0) {
        return (
            <div className={styles.emptyState}>
                <Icon icon="search" size="2xl" />
                <h2 className={styles.emptyStateTitle}>No results found</h2>
                <p className={styles.emptyStateSubtitle}>
                    No matching items found in this category. Try another filter or search term.
                </p>
            </div>
        );
    }

    return (
        <section className={styles.section}>
            {activeFilter === 'songs' && (
                <div className={styles.songList}>
                    {items.map((song, idx) => (
                        <SongRow
                            isCurrent={currentSongId === song.id}
                            isFav={favIds.has(song.id)}
                            isPaused={isPlaybackPaused}
                            key={`${song.id}-${idx}`}
                            onContextMenu={(e) => onOpenSongMenu(e, song)}
                            onOpenAlbum={() => onOpenSongAlbum(song)}
                            onOpenArtist={onOpenArtist}
                            onPlay={() => onPlaySong(song)}
                            onToggleFav={() => onToggleFav(song)}
                            song={song}
                        />
                    ))}
                </div>
            )}

            {activeFilter === 'albums' && (
                <div className={styles.cardGrid}>
                    {items.map((album, idx) => (
                        <SearchAlbumCard
                            album={album}
                            key={`${album.id || album.browseId}-${idx}`}
                            onClick={() => onOpenAlbum(album)}
                            onContextMenu={(e) => onOpenAlbumMenu(e, album)}
                            onOpenArtist={onOpenArtist}
                            onPlay={(e) => {
                                e.stopPropagation();
                                onPlayCollection(LibraryItem.ALBUM, album.id || album.browseId);
                            }}
                        />
                    ))}
                </div>
            )}

            {activeFilter === 'artists' && (
                <div className={styles.cardGrid}>
                    {items.map((artist, idx) => (
                        <SearchArtistCard
                            artist={artist}
                            key={`${artist.id}-${idx}`}
                            onClick={() =>
                                onOpenArtist(
                                    { id: artist.id, name: artist.title },
                                    artist.thumbnail,
                                )
                            }
                            onContextMenu={(e) => onOpenArtistMenu(e, artist)}
                        />
                    ))}
                </div>
            )}

            {(activeFilter === 'community_playlists' || activeFilter === 'featured_playlists') && (
                <div className={styles.cardGrid}>
                    {items.map((pl, idx) => (
                        <SearchPlaylistCard
                            key={`${pl.id}-${idx}`}
                            onClick={() => onOpenPlaylist(pl)}
                            onContextMenu={(e) => onOpenPlaylistMenu(e, pl)}
                            onOpenArtist={onOpenArtist}
                            onPlay={(e) => {
                                e.stopPropagation();
                                onPlayCollection(LibraryItem.PLAYLIST, pl.id);
                            }}
                            playlist={pl}
                        />
                    ))}
                </div>
            )}

            {continuation && (
                <div
                    aria-live="polite"
                    className={styles.loadMoreRow}
                    ref={sentinelRef}
                    role="status"
                >
                    {isLoadingMore && <Spinner size={24} />}
                    {!isLoadingMore && loadMoreError && (
                        <button
                            className={styles.loadMoreRetryButton}
                            onClick={() => onLoadMore(true)}
                            type="button"
                        >
                            Could not load more - retry
                        </button>
                    )}
                </div>
            )}
        </section>
    );
};

interface SearchAlbumCardProps {
    album: any;
    onClick: () => void;
    onContextMenu: (e: ReactMouseEvent) => void;
    onOpenArtist: (artist: ArtistRef, thumbnail?: null | string) => void;
    onPlay: (e: ReactMouseEvent) => void;
}

const SearchAlbumCard = ({
    album,
    onClick,
    onContextMenu,
    onOpenArtist,
    onPlay,
}: SearchAlbumCardProps) => {
    const albumId = album.id || album.browseId;
    const thumb = resolveSearchThumb(album);

    return (
        <div
            className={styles.mediaCard}
            onClick={onClick}
            onContextMenu={onContextMenu}
            onKeyDown={(e) => handleCardKeyDown(e, onClick)}
            onMouseEnter={() => prefetchOxAlbumPage(albumId, thumb)}
            role="button"
            tabIndex={0}
        >
            <div className={styles.mediaCardArtworkWrapper}>
                {thumb ? (
                    <SmartCoverImg
                        alt={album.title}
                        className={styles.mediaCardArtwork}
                        loading="lazy"
                        src={thumb}
                    />
                ) : (
                    <div className={styles.artworkFallbackBox}>
                        <Icon icon="album" size="lg" />
                    </div>
                )}

                <span aria-hidden="true" className={styles.cardArtDim} />

                <button
                    aria-label={`Play ${album.title}`}
                    className={styles.cardPlayOverlay}
                    onClick={onPlay}
                    type="button"
                >
                    <CutoutPlayIcon />
                </button>
            </div>

            <div className={styles.mediaCardTitleRow}>
                <span className={styles.mediaCardTitle}>{album.title}</span>
                {album.explicit && (
                    <ExplicitIndicator
                        explicitStatus={ExplicitStatus.EXPLICIT}
                        size="sm"
                        withSpace={false}
                    />
                )}
            </div>

            <div className={styles.mediaCardSubtitle}>
                {Array.isArray(album.artists) && album.artists.length > 0 ? (
                    <InlineArtistLinks artists={album.artists} onOpenArtist={onOpenArtist} />
                ) : (
                    <span>Album</span>
                )}
                {album.year ? (
                    <>
                        <span className={styles.metaDot}>-</span>
                        <span>{album.year}</span>
                    </>
                ) : null}
            </div>
        </div>
    );
};

interface SearchArtistCardProps {
    artist: any;
    onClick: () => void;
    onContextMenu: (e: ReactMouseEvent) => void;
}

const SearchArtistCard = ({ artist, onClick, onContextMenu }: SearchArtistCardProps) => {
    const thumb = useOxArtistCover(artist);

    return (
        <div
            className={`${styles.mediaCard} ${styles.mediaCardArtist}`}
            onClick={onClick}
            onContextMenu={onContextMenu}
            onKeyDown={(e) => handleCardKeyDown(e, onClick)}
            onMouseEnter={() => artist?.id && prefetchOxArtistPage(artist.id, artist.title)}
            role="button"
            tabIndex={0}
        >
            <div className={`${styles.mediaCardArtworkWrapper} ${styles.mediaCardArtworkRound}`}>
                {thumb ? (
                    <img
                        alt={artist.title}
                        className={styles.mediaCardArtwork}
                        loading="lazy"
                        src={thumb}
                    />
                ) : (
                    <div className={styles.artworkFallbackBox}>
                        <Icon icon="user" size="lg" />
                    </div>
                )}
                <span aria-hidden="true" className={styles.cardArtDim} />
            </div>

            <div className={styles.mediaCardTitleRow}>
                <span className={styles.mediaCardTitle}>{artist.title}</span>
            </div>
            <div className={styles.mediaCardSubtitle}>
                <span>{artist.subscriberCountText || 'Artist'}</span>
            </div>
        </div>
    );
};

interface SearchPlaylistCardProps {
    onClick: () => void;
    onContextMenu: (e: ReactMouseEvent) => void;
    onOpenArtist: (artist: ArtistRef, thumbnail?: null | string) => void;
    onPlay: (e: ReactMouseEvent) => void;
    playlist: any;
}

const SearchPlaylistCard = ({
    onClick,
    onContextMenu,
    onOpenArtist,
    onPlay,
    playlist,
}: SearchPlaylistCardProps) => {
    const thumb = resolveSearchThumb(playlist);

    return (
        <div
            className={styles.mediaCard}
            onClick={onClick}
            onContextMenu={onContextMenu}
            onKeyDown={(e) => handleCardKeyDown(e, onClick)}
            onMouseEnter={() => prefetchOxPlaylistPage(playlist.id, thumb)}
            role="button"
            tabIndex={0}
        >
            <div className={styles.mediaCardArtworkWrapper}>
                {thumb ? (
                    <SmartCoverImg
                        alt={playlist.title}
                        className={styles.mediaCardArtwork}
                        loading="lazy"
                        src={thumb}
                    />
                ) : (
                    <div className={styles.artworkFallbackBox}>
                        <Icon icon="playlist" size="lg" />
                    </div>
                )}

                <span aria-hidden="true" className={styles.cardArtDim} />

                <button
                    aria-label={`Play ${playlist.title}`}
                    className={styles.cardPlayOverlay}
                    onClick={onPlay}
                    type="button"
                >
                    <CutoutPlayIcon />
                </button>
            </div>

            <div className={styles.mediaCardTitleRow}>
                <span className={styles.mediaCardTitle}>{playlist.title}</span>
            </div>
            <div className={styles.mediaCardSubtitle}>
                {playlist.author?.name ? (
                    <button
                        className={styles.inlineLink}
                        onClick={(e) => {
                            e.stopPropagation();
                            onOpenArtist(playlist.author);
                        }}
                        type="button"
                    >
                        {playlist.author.name}
                    </button>
                ) : (
                    <span>Playlist</span>
                )}
                {playlist.songCountText ? (
                    <>
                        <span className={styles.metaDot}>-</span>
                        <span>{playlist.songCountText}</span>
                    </>
                ) : null}
            </div>
        </div>
    );
};

interface SongRowProps {
    isCurrent: boolean;
    isFav: boolean;
    isPaused: boolean;
    onContextMenu: (e: ReactMouseEvent) => void;
    onOpenAlbum: () => void;
    onOpenArtist: (artist: ArtistRef, thumbnail?: null | string) => void;
    onPlay: () => void;
    onToggleFav: () => void;
    song: any;
}

const SongRow = ({
    isCurrent,
    isFav,
    isPaused,
    onContextMenu,
    onOpenAlbum,
    onOpenArtist,
    onPlay,
    onToggleFav,
    song,
}: SongRowProps) => {
    const albumId = song.album?.id;
    const albumName = song.album?.name?.trim() || '';
    const thumb = resolveSearchThumb(song);
    const durationLabel = formatSearchDuration(song.duration, song.durationText);

    const handleAlbumHover = () => {
        const targetId = albumId && !albumId.startsWith('album_') ? albumId : `album_${song.id}`;
        if (targetId && albumName) {
            prefetchOxAlbumPage(targetId, thumb);
        }
    };

    return (
        <div
            className={`${styles.songRow} ${isCurrent ? styles.songRowActive : ''}`}
            onClick={onPlay}
            onContextMenu={onContextMenu}
            onKeyDown={(e) => handleCardKeyDown(e, onPlay)}
            role="button"
            tabIndex={0}
        >
            <div className={styles.songThumbContainer}>
                {thumb ? (
                    <SmartCoverImg
                        alt={song.title}
                        className={styles.songThumb}
                        loading="lazy"
                        src={thumb}
                    />
                ) : (
                    <div className={styles.artworkFallbackBox}>
                        <Icon icon="itemSong" size="sm" />
                    </div>
                )}

                <div className={styles.songPlayOverlay}>
                    {isCurrent && (
                        <div
                            className={`${styles.playingEq} ${isPaused ? styles.playingEqPaused : ''}`}
                        >
                            <span className={styles.playingEqBar} />
                            <span className={styles.playingEqBar} />
                            <span className={styles.playingEqBar} />
                            <span className={styles.playingEqBar} />
                        </div>
                    )}
                    <span className={styles.songHoverGlyph}>
                        <Icon
                            fill="inherit"
                            icon={isCurrent && !isPaused ? 'mediaPause' : 'mediaPlay'}
                            size="sm"
                        />
                    </span>
                </div>
            </div>

            <div className={styles.songDetails}>
                <div className={styles.songTitleRow}>
                    <span className={styles.songTitle}>{song.title}</span>
                    {song.explicit && (
                        <ExplicitIndicator
                            explicitStatus={ExplicitStatus.EXPLICIT}
                            size="sm"
                            withSpace={false}
                        />
                    )}
                </div>
                <div className={styles.songSubtitle}>
                    {Array.isArray(song.artists) && song.artists.length > 0 && (
                        <InlineArtistLinks
                            artists={song.artists}
                            fallbackThumb={thumb}
                            onOpenArtist={onOpenArtist}
                        />
                    )}
                    {albumName && (
                        <span className={styles.songMobileAlbumInline}>
                            {Array.isArray(song.artists) && song.artists.length > 0 && (
                                <span className={styles.metaDot}>-</span>
                            )}
                            <button
                                className={styles.inlineLink}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenAlbum();
                                }}
                                onMouseEnter={handleAlbumHover}
                                title={albumName}
                                type="button"
                            >
                                {albumName}
                            </button>
                        </span>
                    )}
                </div>
            </div>

            {/* Center Album Column */}
            <div className={styles.songAlbumCell}>
                {albumName && (
                    <button
                        className={styles.songAlbumLink}
                        onClick={(e) => {
                            e.stopPropagation();
                            onOpenAlbum();
                        }}
                        onMouseEnter={handleAlbumHover}
                        title={albumName}
                        type="button"
                    >
                        {albumName}
                    </button>
                )}
            </div>

            <div className={styles.songMetaControls}>
                <button
                    aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    className={`${styles.rowActionBtn} ${isFav ? styles.rowActionBtnActive : ''}`}
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleFav();
                    }}
                    title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    type="button"
                >
                    <Icon
                        color={isFav ? 'primary' : undefined}
                        fill={isFav ? 'primary' : undefined}
                        icon="favorite"
                        size="sm"
                    />
                </button>

                <span aria-hidden={!durationLabel || undefined} className={styles.songDuration}>
                    {durationLabel}
                </span>

                <button
                    aria-label={`More options for ${song.title}`}
                    className={`${styles.rowActionBtn} ${styles.songRowMoreBtn}`}
                    onClick={onContextMenu}
                    title="More options"
                    type="button"
                >
                    <Icon icon="ellipsisHorizontal" size="sm" />
                </button>
            </div>
        </div>
    );
};

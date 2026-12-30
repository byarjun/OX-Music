const LOCAL_BACKEND_MEDIA_PATH_RE = /^\/api\/local\/(?:artwork|stream)\/?$/;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', '[::1]', 'localhost']);

interface PlaylistImageFields {
    coverCollageUrls?: string[];
    imageUrl?: null | string;
}

interface SongImageFields {
    albumArtists?: Array<{ imageUrl?: null | string }> | null;
    artists?: Array<{ imageUrl?: null | string }> | null;
    imageUrl?: null | string;
}

export function getRuntimeBackendToken(): string {
    if (typeof window === 'undefined') {
        return '';
    }
    try {
        const api = (window as { api?: { utils?: { getBackendToken?: () => string } } }).api;
        return api?.utils?.getBackendToken?.()?.trim() || '';
    } catch {
        return '';
    }
}

export function isLocalBackendMediaUrl(url?: null | string): boolean {
    if (!url || typeof url !== 'string') {
        return false;
    }
    const trimmed = url.trim();
    if (!trimmed) {
        return false;
    }

    if (trimmed.startsWith('/')) {
        const pathname = trimmed.split(/[?#]/, 1)[0];
        return LOCAL_BACKEND_MEDIA_PATH_RE.test(pathname);
    }

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return false;
        }
        if (!LOCAL_BACKEND_MEDIA_PATH_RE.test(parsed.pathname)) {
            return false;
        }
        if (LOOPBACK_HOSTS.has(parsed.hostname)) {
            return true;
        }
        if (typeof window !== 'undefined' && window.location?.host === parsed.host) {
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

export function refreshLocalBackendToken(url: string, tokenOverride?: string): string {
    if (!url || !isLocalBackendMediaUrl(url)) {
        return url;
    }
    const token = (tokenOverride ?? getRuntimeBackendToken()).trim();
    return rewriteQueryToken(url, token || null);
}

export function refreshLocalTokensInPlaylist<T extends PlaylistImageFields>(
    playlist: T,
    tokenOverride?: string,
): T {
    return transformPlaylistImageTokens(playlist, (url) =>
        refreshLocalBackendToken(url, tokenOverride),
    );
}

export function refreshLocalTokensInSong<T extends SongImageFields>(
    song: T,
    tokenOverride?: string,
): T {
    return transformSongImageTokens(song, (url) => refreshLocalBackendToken(url, tokenOverride));
}

export function stripLocalBackendToken(url: string): string {
    if (!url || !isLocalBackendMediaUrl(url)) {
        return url;
    }
    return rewriteQueryToken(url, null);
}

export function stripLocalTokensFromPlaylist<T extends PlaylistImageFields>(playlist: T): T {
    return transformPlaylistImageTokens(playlist, stripLocalBackendToken);
}

export function stripLocalTokensFromSong<T extends SongImageFields>(song: T): T {
    return transformSongImageTokens(song, stripLocalBackendToken);
}

function rewriteQueryToken(rawUrl: string, nextToken: null | string): string {
    const trimmed = rawUrl.trim();
    const isRelative = trimmed.startsWith('/');
    try {
        const base = isRelative ? 'http://127.0.0.1:5000' : undefined;
        const parsed = new URL(trimmed, base);
        if (nextToken) {
            parsed.searchParams.set('token', nextToken);
        } else {
            parsed.searchParams.delete('token');
        }
        if (isRelative) {
            return `${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
        return parsed.toString();
    } catch {
        return rawUrl;
    }
}

function transformPlaylistImageTokens<T extends PlaylistImageFields>(
    playlist: T,
    transform: (url: string) => string,
): T {
    if (!playlist || typeof playlist !== 'object') {
        return playlist;
    }
    let changed = false;
    const nextImageUrl =
        typeof playlist.imageUrl === 'string' ? transform(playlist.imageUrl) : playlist.imageUrl;
    if (nextImageUrl !== playlist.imageUrl) {
        changed = true;
    }

    let nextCollage = playlist.coverCollageUrls;
    if (Array.isArray(playlist.coverCollageUrls)) {
        const mapped = playlist.coverCollageUrls.map((url) =>
            typeof url === 'string' ? transform(url) : url,
        );
        if (mapped.some((url, idx) => url !== playlist.coverCollageUrls![idx])) {
            nextCollage = mapped;
            changed = true;
        }
    }

    if (!changed) {
        return playlist;
    }
    return {
        ...playlist,
        ...(playlist.coverCollageUrls !== undefined ? { coverCollageUrls: nextCollage } : {}),
        imageUrl: nextImageUrl,
    };
}

function transformSongImageTokens<T extends SongImageFields>(
    song: T,
    transform: (url: string) => string,
): T {
    if (!song || typeof song !== 'object') {
        return song;
    }
    let changed = false;
    const nextImageUrl =
        typeof song.imageUrl === 'string' ? transform(song.imageUrl) : song.imageUrl;
    if (nextImageUrl !== song.imageUrl) {
        changed = true;
    }

    let nextArtists = song.artists;
    if (Array.isArray(song.artists)) {
        let artistsChanged = false;
        const mapped = song.artists.map((artist) => {
            if (!artist || typeof artist.imageUrl !== 'string') {
                return artist;
            }
            const nextUrl = transform(artist.imageUrl);
            if (nextUrl === artist.imageUrl) {
                return artist;
            }
            artistsChanged = true;
            return { ...artist, imageUrl: nextUrl };
        });
        if (artistsChanged) {
            nextArtists = mapped;
            changed = true;
        }
    }

    let nextAlbumArtists = song.albumArtists;
    if (Array.isArray(song.albumArtists)) {
        let albumArtistsChanged = false;
        const mapped = song.albumArtists.map((artist) => {
            if (!artist || typeof artist.imageUrl !== 'string') {
                return artist;
            }
            const nextUrl = transform(artist.imageUrl);
            if (nextUrl === artist.imageUrl) {
                return artist;
            }
            albumArtistsChanged = true;
            return { ...artist, imageUrl: nextUrl };
        });
        if (albumArtistsChanged) {
            nextAlbumArtists = mapped;
            changed = true;
        }
    }

    if (!changed) {
        return song;
    }
    return {
        ...song,
        ...(song.albumArtists !== undefined ? { albumArtists: nextAlbumArtists } : {}),
        ...(song.artists !== undefined ? { artists: nextArtists } : {}),
        imageUrl: nextImageUrl,
    };
}

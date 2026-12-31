export const OX_STORAGE_KEYS = {
    albumHistory: 'ox_album_history',
    artistCovers: 'ox_artist_covers_v1',
    eqCustomPresets: 'ox_eq_custom_presets_v1',
    favoriteAlbums: 'ox_user_favorite_albums',
    favoriteArtists: 'ox_user_favorite_artists',
    favorites: 'ox_user_favorites',
    hiddenQuickPicks: 'ox_hidden_quick_picks',
    homeLanguages: 'ox_home_languages',
    imageCache: 'ox_image_cache_v2',
    onboardingState: 'ox_onboarding_state',
    playbackHistoryStats: 'ox_playback_history_stats',
    playHistory: 'ox_play_history',
    playlists: 'ox_user_playlists',
    recentRecommendedTracks: 'ox_recent_recommended_tracks',
    recentSearches: 'ox_recent_searches',
    rightSidebarTab: 'ox-right-sidebar-tab',
    userProfile: 'ox_user_profile',
} as const;

export const OX_STORAGE_PREFIXES = {
    homePendingSnapshot: 'ox_home_pending_snapshot_v1:',
    homeSnapshot: 'ox_home_snapshot_v3:',
    playlistFolderState: 'ox:playlist-folder-state:',
    playlistSongs: 'ox_playlist_songs_',
} as const;

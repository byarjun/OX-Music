# Environment variables for settings (web / Docker)

These variables override app settings **on first run** when no persisted settings exist. They are injected via `settings.js` and only apply to the **web** build.

**Naming & precedence:** Every setting accepts a preferred `OX_*` variable and a backward-compatible legacy `FS_*` alias. When an `OX_*` variable is set to a non-empty, valid value, it takes precedence over `FS_*`. Empty strings (`""`), whitespace-only invalid values, and unsubstituted template placeholders (`${OX_...}` / `${FS_...}`) fall back to the legacy `FS_*` alias or the app default.

**Format:** All values are strings; booleans use `true`/`false`, numbers are numeric strings. Leave unset or empty to use the default.

---

## General

| Setting | Default | Preferred (`OX_*`) | Legacy alias (`FS_*`) | Available values / Description |
|---------|---------|--------------------|-----------------------|--------------------------------|
| `general.accent` | `rgb(53, 116, 252)` | `OX_GENERAL_ACCENT` | `FS_GENERAL_ACCENT` | CSS `rgb(r, g, b)` string (e.g. `rgb(53, 116, 252)`). Invalid values are ignored. |
| `general.albumBackground` | `false` | `OX_GENERAL_ALBUM_BACKGROUND` | `FS_GENERAL_ALBUM_BACKGROUND` | `true` / `false` - Show album background image. |
| `general.albumBackgroundBlur` | `3` | `OX_GENERAL_ALBUM_BACKGROUND_BLUR` | `FS_GENERAL_ALBUM_BACKGROUND_BLUR` | Blur amount for album background (number). |
| `general.artistBackground` | `true` | `OX_GENERAL_ARTIST_BACKGROUND` | `FS_GENERAL_ARTIST_BACKGROUND` | `true` / `false` - Show artist background image. |
| `general.artistBackgroundBlur` | `3` | `OX_GENERAL_ARTIST_BACKGROUND_BLUR` | `FS_GENERAL_ARTIST_BACKGROUND_BLUR` | Blur amount for artist background (number). |
| `general.blurExplicitImages` | `false` | `OX_GENERAL_BLUR_EXPLICIT_IMAGES` | `FS_GENERAL_BLUR_EXPLICIT_IMAGES` | `true` / `false` - Blur explicit images. |
| `general.combinedLyricsAndVisualizer` | `false` | `OX_GENERAL_COMBINED_LYRICS_AND_VISUALIZER` | `FS_GENERAL_COMBINED_LYRICS_AND_VISUALIZER` | `true` / `false` - Combine lyrics and visualizer panel. |
| `general.enableGridMultiSelect` | `false` | `OX_GENERAL_ENABLE_GRID_MULTI_SELECT` | `FS_GENERAL_ENABLE_GRID_MULTI_SELECT` | `true` / `false` - Enable multi-select in grid views. |
| `general.externalLinks` | `true` | `OX_GENERAL_EXTERNAL_LINKS` | `FS_GENERAL_EXTERNAL_LINKS` | `true` / `false` - Show external links in UI. |
| `general.followCurrentSong` | `true` | `OX_GENERAL_FOLLOW_CURRENT_SONG` | `FS_GENERAL_FOLLOW_CURRENT_SONG` | `true` / `false` - Follow current song in list. |
| `general.followSystemTheme` | `false` | `OX_GENERAL_FOLLOW_SYSTEM_THEME` | `FS_GENERAL_FOLLOW_SYSTEM_THEME` | `true` / `false` - Use OS light/dark preference. |
| `general.fullscreenAutoOpenTimeout` | `0` | `OX_GENERAL_FULLSCREEN_AUTO_OPEN_TIMEOUT` | `FS_GENERAL_FULLSCREEN_AUTO_OPEN_TIMEOUT` | Seconds before auto-opening fullscreen player (`0` disables). |
| `general.homeFeature` | `true` | `OX_GENERAL_HOME_FEATURE` | `FS_GENERAL_HOME_FEATURE` | `true` / `false` - Show home featured carousel. |
| `general.homeFeatureStyle` | `single` | `OX_GENERAL_HOME_FEATURE_STYLE` | `FS_GENERAL_HOME_FEATURE_STYLE` | `multiple` / `single` - Home featured carousel style. |
| `general.imagePlaceholderPriority` | `thumbhash` | `OX_GENERAL_IMAGE_PLACEHOLDER_PRIORITY` | `FS_GENERAL_IMAGE_PLACEHOLDER_PRIORITY` | `thumbhash` / `blurhash` / `dominantColor` / `off` - Which image placeholder shows first while art loads; `off` disables placeholders. |
| `general.language` | `en` | `OX_GENERAL_LANGUAGE` | `FS_GENERAL_LANGUAGE` | UI language code (e.g. `en`, `de`, `fr`). |
| `general.theme` | `defaultDark` | `OX_GENERAL_THEME` | `FS_GENERAL_THEME` | One of: `ayuDark`, `ayuLight`, `catppuccinLatte`, `catppuccinMocha`, `defaultDark`, `defaultLight`, `dracula`, `githubDark`, `githubLight`, `glassyDark`, `gruvboxDark`, `gruvboxLight`, `highContrastDark`, `highContrastLight`, `materialDark`, `materialLight`, `monokai`, `nightOwl`, `nord`, `oneDark`, `rosePine`, `rosePineDawn`, `rosePineMoon`, `shadesOfPurple`, `solarizedDark`, `solarizedLight`, `tokyoNight`, `vscodeDarkPlus`, `vscodeLightPlus`. |
| `general.themeDark` | `defaultDark` | `OX_GENERAL_THEME_DARK` | `FS_GENERAL_THEME_DARK` | Same as theme (used when system is dark). |
| `general.themeLight` | `defaultLight` | `OX_GENERAL_THEME_LIGHT` | `FS_GENERAL_THEME_LIGHT` | Same as theme (used when system is light). |
| `general.lastfmApiKey` | *(empty)* | `OX_GENERAL_LASTFM_API_KEY` | `FS_GENERAL_LASTFM_API_KEY` | Last.fm API key. |
| `general.lastFM` | `true` | `OX_GENERAL_LAST_FM` | `FS_GENERAL_LAST_FM` | `true` / `false` - Enable Last.fm. |
| `general.listenBrainz` | `true` | `OX_GENERAL_LISTEN_BRAINZ` | `FS_GENERAL_LISTEN_BRAINZ` | `true` / `false` - ListenBrainz links. |
| `general.musicBrainz` | `true` | `OX_GENERAL_MUSIC_BRAINZ` | `FS_GENERAL_MUSIC_BRAINZ` | `true` / `false` - MusicBrainz links. |
| `general.nativeAspectRatio` | `false` | `OX_GENERAL_NATIVE_ASPECT_RATIO` | `FS_GENERAL_NATIVE_ASPECT_RATIO` | `true` / `false` - Use native cover art aspect ratio. |
| `general.nativeSpotify` | `false` | `OX_GENERAL_SPOTIFY_NATIVE_APP` | `FS_GENERAL_SPOTIFY_NATIVE_APP` | `true` / `false` - Open Spotify links in the native Spotify app. |
| `general.pathReplace` | *(empty)* | `OX_GENERAL_PATH_REPLACE` | `FS_GENERAL_PATH_REPLACE` | Path pattern to replace (e.g. server path in Docker). |
| `general.pathReplaceWith` | *(empty)* | `OX_GENERAL_PATH_REPLACE_WITH` | `FS_GENERAL_PATH_REPLACE_WITH` | Replacement path. |
| `general.playerbarOpenDrawer` | `false` | `OX_GENERAL_PLAYERBAR_OPEN_DRAWER` | `FS_GENERAL_PLAYERBAR_OPEN_DRAWER` | `true` / `false` - Open queue/lyrics as drawer from player bar. |
| `general.primaryShade` | `6` | `OX_GENERAL_PRIMARY_SHADE` | `FS_GENERAL_PRIMARY_SHADE` | Mantine primary shade 0-9 (number). |
| `general.qobuz` | `true` | `OX_GENERAL_QOBUZ` | `FS_GENERAL_QOBUZ` | `true` / `false` - Qobuz links. |
| `general.resume` | `true` | `OX_GENERAL_RESUME` | `FS_GENERAL_RESUME` | `true` / `false` - Resume playback on load. |
| `general.showFavorites` | `true` | `OX_GENERAL_SHOW_FAVORITES` | `FS_GENERAL_SHOW_FAVORITES` | `true` / `false` - Show favorites in navigation. |
| `general.showLyricsInSidebar` | `true` | `OX_GENERAL_SHOW_LYRICS_IN_SIDEBAR` | `FS_GENERAL_SHOW_LYRICS_IN_SIDEBAR` | `true` / `false` - Show lyrics in sidebar. |
| `general.showQueueInSidebar` | `true` | `OX_GENERAL_SHOW_QUEUE_IN_SIDEBAR` | `FS_GENERAL_SHOW_QUEUE_IN_SIDEBAR` | `true` / `false` - Show queue in sidebar. |
| `general.showRatings` | `true` | `OX_GENERAL_SHOW_RATINGS` | `FS_GENERAL_SHOW_RATINGS` | `true` / `false` - Show star ratings. |
| `general.showVisualizerInSidebar` | `true` | `OX_GENERAL_SHOW_VISUALIZER_IN_SIDEBAR` | `FS_GENERAL_SHOW_VISUALIZER_IN_SIDEBAR` | `true` / `false` - Show visualizer in sidebar. |
| `general.sidebarCollapsedNavigation` | `true` | `OX_GENERAL_SIDEBAR_COLLAPSED_NAVIGATION` | `FS_GENERAL_SIDEBAR_COLLAPSED_NAVIGATION` | `true` / `false` - Start with collapsed sidebar nav. |
| `general.sidebarCollapseShared` | `false` | `OX_GENERAL_SIDEBAR_COLLAPSE_SHARED` | `FS_GENERAL_SIDEBAR_COLLAPSE_SHARED` | `true` / `false` - Share sidebar collapse state. |
| `general.sidebarImageExpand` | `false` | `OX_GENERAL_SIDEBAR_IMAGE_EXPAND` | `FS_GENERAL_SIDEBAR_IMAGE_EXPAND` | `true` / `false` - Show the player-bar album-art button that expands art into the sidebar. |
| `general.sidebarPlaylistFolders` | `true` | `OX_GENERAL_SIDEBAR_PLAYLIST_FOLDERS` | `FS_GENERAL_SIDEBAR_PLAYLIST_FOLDERS` | `true` / `false` - Group playlists into folders by name separator. |
| `general.sidebarPlaylistFolderSeparator` | `/` | `OX_GENERAL_SIDEBAR_PLAYLIST_FOLDER_SEPARATOR` | `FS_GENERAL_SIDEBAR_PLAYLIST_FOLDER_SEPARATOR` | Character or string that separates folder levels in a playlist name. Empty = use default. |
| `general.sidebarPlaylistFolderTreeIndent` | `16` | `OX_GENERAL_SIDEBAR_PLAYLIST_FOLDER_TREE_INDENT` | `FS_GENERAL_SIDEBAR_PLAYLIST_FOLDER_TREE_INDENT` | Pixels each tree level is indented (0-64). |
| `general.sidebarPlaylistFolderTreeLineColor` | *(empty)* | `OX_GENERAL_SIDEBAR_PLAYLIST_FOLDER_TREE_LINE_COLOR` | `FS_GENERAL_SIDEBAR_PLAYLIST_FOLDER_TREE_LINE_COLOR` | CSS color for tree connecting lines. Empty = theme default. |
| `general.sidebarPlaylistFolderView` | `tree` | `OX_GENERAL_SIDEBAR_PLAYLIST_FOLDER_VIEW` | `FS_GENERAL_SIDEBAR_PLAYLIST_FOLDER_VIEW` | `single` / `tree` / `navigation` - How folders are displayed in the sidebar. |
| `general.sidebarPlaylistList` | `true` | `OX_GENERAL_SIDEBAR_PLAYLIST_LIST` | `FS_GENERAL_SIDEBAR_PLAYLIST_LIST` | `true` / `false` - Show playlist list in sidebar. |
| `general.sidebarPlaylistMode` | `expanded` | `OX_GENERAL_SIDEBAR_PLAYLIST_MODE` | `FS_GENERAL_SIDEBAR_PLAYLIST_MODE` | `compact` / `expanded` - Sidebar playlist row layout. |
| `general.sidebarPlaylistSorting` | `false` | `OX_GENERAL_SIDEBAR_PLAYLIST_SORTING` | `FS_GENERAL_SIDEBAR_PLAYLIST_SORTING` | `true` / `false` - Enable playlist sorting in sidebar. |
| `general.sideQueueType` | `sideQueue` | `OX_GENERAL_SIDE_QUEUE_TYPE` | `FS_GENERAL_SIDE_QUEUE_TYPE` | `sideDrawerQueue` / `sideQueue` - Side play queue style. |
| `general.sideQueueLayout` | `horizontal` | `OX_GENERAL_SIDE_QUEUE_LAYOUT` | `FS_GENERAL_SIDE_QUEUE_LAYOUT` | `horizontal` / `vertical` - Attached side queue layout orientation. |
| `general.spotify` | `true` | `OX_GENERAL_SPOTIFY` | `FS_GENERAL_SPOTIFY` | `true` / `false` - Show Spotify links. |
| `general.useThemeAccentColor` | `false` | `OX_GENERAL_USE_THEME_ACCENT_COLOR` | `FS_GENERAL_USE_THEME_ACCENT_COLOR` | `true` / `false` - Use theme's accent color instead of custom. |
| `general.useThemePrimaryShade` | `true` | `OX_GENERAL_USE_THEME_PRIMARY_SHADE` | `FS_GENERAL_USE_THEME_PRIMARY_SHADE` | `true` / `false` - Use theme's primary shade. |
| `general.zoomFactor` | `100` | `OX_GENERAL_ZOOM_FACTOR` | `FS_GENERAL_ZOOM_FACTOR` | UI zoom percentage (number). |

---

## Playback

| Setting path | Default | Preferred (`OX_*`) | Legacy alias (`FS_*`) | Available values / Description |
|--------------|---------|--------------------|-----------------------|--------------------------------|
| `playback.mediaSession` | `false` | `OX_PLAYBACK_MEDIA_SESSION` | `FS_PLAYBACK_MEDIA_SESSION` | `true` / `false` - Media Session API (e.g. browser/media keys). |
| `playback.webAudio` | `true` | `OX_PLAYBACK_WEB_AUDIO` | `FS_PLAYBACK_WEB_AUDIO` | `true` / `false` - Use Web Audio for playback. |
| `playback.audioFadeOnStatusChange` | `true` | `OX_PLAYBACK_AUDIO_FADE_ON_STATUS_CHANGE` | `FS_PLAYBACK_AUDIO_FADE_ON_STATUS_CHANGE` | `true` / `false` - Fade on play/pause. |
| `playback.preservePitch` | `true` | `OX_PLAYBACK_PRESERVE_PITCH` | `FS_PLAYBACK_PRESERVE_PITCH` | `true` / `false` - Preserve pitch when changing speed. |
| `playback.scrobble.enabled` | `true` | `OX_PLAYBACK_SCROBBLE_ENABLED` | `FS_PLAYBACK_SCROBBLE_ENABLED` | `true` / `false` - Enable scrobbling. |
| `playback.scrobble.notify` | `false` | `OX_PLAYBACK_SCROBBLE_NOTIFY` | `FS_PLAYBACK_SCROBBLE_NOTIFY` | `true` / `false` - Scrobble notifications. |
| `playback.scrobble.scrobbleAtDuration` | `240` | `OX_PLAYBACK_SCROBBLE_AT_DURATION` | `FS_PLAYBACK_SCROBBLE_AT_DURATION` | Seconds of playback before scrobble. |
| `playback.scrobble.scrobbleAtPercentage` | `75` | `OX_PLAYBACK_SCROBBLE_AT_PERCENTAGE` | `FS_PLAYBACK_SCROBBLE_AT_PERCENTAGE` | Percentage of track before scrobble. |
| `playback.transcode.enabled` | `false` | `OX_PLAYBACK_TRANSCODE_ENABLED` | `FS_PLAYBACK_TRANSCODE_ENABLED` | `true` / `false` - Enable transcoding. |
| `playback.transcode.format` | *(unset)* | `OX_PLAYBACK_TRANSCODE_FORMAT` | `FS_PLAYBACK_TRANSCODE_FORMAT` | Transcode format string (codec/container), e.g. server-specific value. Empty = use default. |
| `playback.transcode.bitrate` | *(unset)* | `OX_PLAYBACK_TRANSCODE_BITRATE` | `FS_PLAYBACK_TRANSCODE_BITRATE` | Transcode bitrate (number, kbps or as defined by server). |
| `playback.filters` | `[]` | `OX_PLAYBACK_FILTERS` | `FS_PLAYBACK_FILTERS` | JSON array of player filters: each object needs `id`, `field`, `operator`, `value`; optional `isEnabled`. Invalid JSON or shape is ignored. |

---

## Discord

| Setting path | Default | Preferred (`OX_*`) | Legacy alias (`FS_*`) | Available values / Description |
|--------------|---------|--------------------|-----------------------|--------------------------------|
| `discord.enabled` | `false` | `OX_DISCORD_ENABLED` | `FS_DISCORD_ENABLED` | `true` / `false` - Discord rich presence. |
| `discord.clientId` | *(built-in)* | `OX_DISCORD_CLIENT_ID` | `FS_DISCORD_CLIENT_ID` | Custom Discord application ID. |
| `discord.displayType` | `ox-music` | `OX_DISCORD_DISPLAY_TYPE` | `FS_DISCORD_DISPLAY_TYPE` | `artist` / `ox-music` / `song`. |
| `discord.linkType` | `none` | `OX_DISCORD_LINK_TYPE` | `FS_DISCORD_LINK_TYPE` | `last_fm` / `musicbrainz` / `musicbrainz_last_fm` / `none`. |
| `discord.showAsListening` | `false` | `OX_DISCORD_SHOW_AS_LISTENING` | `FS_DISCORD_SHOW_AS_LISTENING` | `true` / `false`. |
| `discord.showPaused` | `true` | `OX_DISCORD_SHOW_PAUSED` | `FS_DISCORD_SHOW_PAUSED` | `true` / `false` - Show paused state. |
| `discord.showServerImage` | `false` | `OX_DISCORD_SHOW_SERVER_IMAGE` | `FS_DISCORD_SHOW_SERVER_IMAGE` | `true` / `false`. |
| `discord.showStateIcon` | `true` | `OX_DISCORD_SHOW_STATE_ICON` | `FS_DISCORD_SHOW_STATE_ICON` | `true` / `false`. |

---

## Lyrics

| Setting path | Default | Preferred (`OX_*`) | Legacy alias (`FS_*`) | Available values / Description |
|--------------|---------|--------------------|-----------------------|--------------------------------|
| `lyrics.fetch` | `true` | `OX_LYRICS_FETCH` | `FS_LYRICS_FETCH` | `true` / `false` - Fetch lyrics. |
| `lyrics.follow` | `true` | `OX_LYRICS_FOLLOW` | `FS_LYRICS_FOLLOW` | `true` / `false` - Follow current line. |
| `lyrics.delayMs` | `0` | `OX_LYRICS_DELAY_MS` | `FS_LYRICS_DELAY_MS` | Sync delay in milliseconds. |
| `lyrics.lineLeadTimeMs` | `800` | `OX_LYRICS_LINE_LEAD_TIME_MS` | `FS_LYRICS_LINE_LEAD_TIME_MS` | Milliseconds before a line becomes active while following. |
| `lyrics.followScrollAlignment` | `0` | `OX_LYRICS_FOLLOW_SCROLL_ALIGNMENT` | `FS_LYRICS_FOLLOW_SCROLL_ALIGNMENT` | Vertical follow position. `0` centers the active line; negative moves it higher, positive moves it lower (`-50` to `50`). |
| `lyrics.preferLocalLyrics` | `true` | `OX_LYRICS_PREFER_LOCAL` | `FS_LYRICS_PREFER_LOCAL` | `true` / `false` - Prefer local lyric files. |
| `lyrics.showMatch` | `true` | `OX_LYRICS_SHOW_MATCH` | `FS_LYRICS_SHOW_MATCH` | `true` / `false`. |
| `lyrics.showProvider` | `true` | `OX_LYRICS_SHOW_PROVIDER` | `FS_LYRICS_SHOW_PROVIDER` | `true` / `false`. |
| `lyrics.enableAutoTranslation` | `false` | `OX_LYRICS_ENABLE_AUTO_TRANSLATION` | `FS_LYRICS_ENABLE_AUTO_TRANSLATION` | `true` / `false`. |
| `lyrics.translationApiKey` | *(empty)* | `OX_LYRICS_TRANSLATION_API_KEY` | `FS_LYRICS_TRANSLATION_API_KEY` | API key for lyric translation. |
| `lyrics.translationTargetLanguage` | `en` | `OX_LYRICS_TRANSLATION_TARGET_LANGUAGE` | `FS_LYRICS_TRANSLATION_TARGET_LANGUAGE` | Target language code. |
| `lyrics.alignment` | `center` | `OX_LYRICS_ALIGNMENT` | `FS_LYRICS_ALIGNMENT` | `center` / `left` / `right`. |

---

## Lyrics display

Applies to the default lyrics display profile (`lyricsDisplay.default`).

| Setting path | Default | Preferred (`OX_*`) | Legacy alias (`FS_*`) | Available values / Description |
|--------------|---------|--------------------|-----------------------|--------------------------------|
| `lyricsDisplay.default.paddingLeft` | `0` | `OX_LYRICS_PADDING_LEFT` | `FS_LYRICS_PADDING_LEFT` | Left content padding as a percentage (`0`-`20`). |
| `lyricsDisplay.default.paddingRight` | `0` | `OX_LYRICS_PADDING_RIGHT` | `FS_LYRICS_PADDING_RIGHT` | Right content padding as a percentage (`0`-`20`). |

---

## Auto DJ

| Setting path | Default | Preferred (`OX_*`) | Legacy alias (`FS_*`) | Available values / Description |
|--------------|---------|--------------------|-----------------------|--------------------------------|
| `autoDJ.albumStrategy` | `similar` | `OX_AUTO_DJ_ALBUM_STRATEGY` | `FS_AUTO_DJ_ALBUM_STRATEGY` | `similar` / `library_random`. |
| `autoDJ.allowDuplicates` | `false` | `OX_AUTO_DJ_ALLOW_DUPLICATES` | `FS_AUTO_DJ_ALLOW_DUPLICATES` | `true` / `false` - Allow songs or albums already in the queue to be added again. |
| `autoDJ.enabled` | `false` | `OX_AUTO_DJ_ENABLED` | `FS_AUTO_DJ_ENABLED` | `true` / `false`. |
| `autoDJ.itemCount` | `5` | `OX_AUTO_DJ_ITEM_COUNT` | `FS_AUTO_DJ_ITEM_COUNT` | Number of items to add. |
| `autoDJ.mode` | `songs` | `OX_AUTO_DJ_MODE` | `FS_AUTO_DJ_MODE` | `songs` / `albums`. |
| `autoDJ.onlySimilar` | `false` | `OX_AUTO_DJ_ONLY_SIMILAR` | `FS_AUTO_DJ_ONLY_SIMILAR` | `true` / `false` - Treat item count as a maximum; use the first non-empty source (similar, then genre, artist, or random) and do not fill from later sources. |
| `autoDJ.songStrategy` | `similar` | `OX_AUTO_DJ_SONG_STRATEGY` | `FS_AUTO_DJ_SONG_STRATEGY` | `similar` / `library_random`. |
| `autoDJ.timing` | `1` | `OX_AUTO_DJ_TIMING` | `FS_AUTO_DJ_TIMING` | Timing value (number). |

---

## CSS

| Setting path | Default | Preferred (`OX_*`) | Legacy alias (`FS_*`) | Available values / Description |
|--------------|---------|--------------------|-----------------------|--------------------------------|
| `css.content` | *(empty)* | `OX_CSS_CONTENT` | `FS_CSS_CONTENT` | Custom CSS string (sanitized like in-app custom CSS). Set `OX_CSS_ENABLED=true` (or legacy `FS_CSS_ENABLED=true`) to apply. |
| `css.enabled` | `false` | `OX_CSS_ENABLED` | `FS_CSS_ENABLED` | `true` / `false` - Enable custom CSS. |

---

## Font

| Setting path | Default | Preferred (`OX_*`) | Legacy alias (`FS_*`) | Available values / Description |
|--------------|---------|--------------------|-----------------------|--------------------------------|
| `font.type` | `builtIn` | `OX_FONT_TYPE` | `FS_FONT_TYPE` | `builtIn` / `system` / `custom`. |
| `font.builtIn` | `Inter` | `OX_FONT_BUILT_IN` | `FS_FONT_BUILT_IN` | Built-in font name. |
| `font.system` | *(empty)* | `OX_FONT_SYSTEM` | `FS_FONT_SYSTEM` | System font name (when type is `system`). |

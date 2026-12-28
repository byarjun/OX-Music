import { ipcRenderer } from 'electron';

import { PlayerData } from '/@/shared/types/domain-types';

const initialize = (data: { extraParameters?: string[]; properties?: Record<string, any> }) => {
    return ipcRenderer.invoke('player-initialize', data);
};

const restart = (data: { extraParameters?: string[]; properties?: Record<string, any> }) => {
    return ipcRenderer.invoke('player-restart', data);
};

const isRunning = () => {
    return ipcRenderer.invoke('player-is-running');
};

const cleanup = () => {
    return ipcRenderer.invoke('player-clean-up');
};

const setProperties = (data: Record<string, any>) => {
    ipcRenderer.send('player-set-properties', data);
};

const autoNext = (url?: string) => {
    ipcRenderer.send('player-auto-next', url);
};

const currentTime = () => {
    ipcRenderer.send('player-current-time');
};

const mute = (mute: boolean) => {
    ipcRenderer.send('player-mute', mute);
};

const next = () => {
    ipcRenderer.send('player-next');
};

const pause = () => {
    ipcRenderer.send('player-pause');
};

const play = () => {
    ipcRenderer.send('player-play');
};

const previous = () => {
    ipcRenderer.send('player-previous');
};

const seek = (seconds: number) => {
    ipcRenderer.send('player-seek', seconds);
};

const seekTo = (seconds: number) => {
    ipcRenderer.send('player-seek-to', seconds);
};

const setQueue = (current?: string, next?: string, pause?: boolean) => {
    ipcRenderer.send('player-set-queue', current, next, pause);
};

const setQueueNext = (url?: string) => {
    ipcRenderer.send('player-set-queue-next', url);
};

const stop = () => {
    ipcRenderer.send('player-stop');
};

const volume = (value: number) => {
    ipcRenderer.send('player-volume', value);
};

const quit = () => {
    ipcRenderer.send('player-quit');
};

const getCurrentTime = async () => {
    return ipcRenderer.invoke('player-get-time');
};

const updateMetadata = (data: PlayerData) => {
    ipcRenderer.send('player-update-metadata', data);
};

const getMetadata = async () => {
    return ipcRenderer.invoke('player-metadata');
};

const getStreamMetadata = async () => {
    return ipcRenderer.invoke('player-stream-metadata');
};

const getAudioDevices = async () => {
    return ipcRenderer.invoke('player-get-audio-devices');
};

const onMpvEvent = <Args extends unknown[]>(channel: string, cb: (...args: Args) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, ...args: Args) => {
        cb(...args);
    };
    ipcRenderer.on(channel, listener);
    return () => {
        ipcRenderer.removeListener(channel, listener);
    };
};

const rendererTrackEnded = (cb: () => void) => {
    return onMpvEvent('renderer-player-track-ended', () => cb());
};

const rendererAutoNext = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-auto-next', (data: PlayerData) => cb(data));
};

const rendererCurrentTime = (cb: (data: number) => void) => {
    return onMpvEvent('renderer-player-current-time', (data: number) => cb(data));
};

const rendererNext = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-next', (data: PlayerData) => cb(data));
};

const rendererNextAlbum = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-next-album', (data: PlayerData) => cb(data));
};

const rendererPause = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-pause', (data: PlayerData) => cb(data));
};

const rendererPlay = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-play', (data: PlayerData) => cb(data));
};

const rendererPlayPause = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-play-pause', (data: PlayerData) => cb(data));
};

const rendererPrevious = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-previous', (data: PlayerData) => cb(data));
};

const rendererPreviousAlbum = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-previous-album', (data: PlayerData) => cb(data));
};

const rendererStop = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-stop', (data: PlayerData) => cb(data));
};

const rendererSkipForward = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-skip-forward', (data: PlayerData) => cb(data));
};

const rendererSkipBackward = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-skip-backward', (data: PlayerData) => cb(data));
};

const rendererVolumeUp = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-volume-up', (data: PlayerData) => cb(data));
};

const rendererVolumeDown = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-volume-down', (data: PlayerData) => cb(data));
};

const rendererVolumeMute = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-volume-mute', (data: PlayerData) => cb(data));
};

const rendererToggleRepeat = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-toggle-repeat', (data: PlayerData) => cb(data));
};

const rendererToggleShuffle = (cb: (data: PlayerData) => void) => {
    return onMpvEvent('renderer-player-toggle-shuffle', (data: PlayerData) => cb(data));
};

const rendererQuit = (cb: () => void) => {
    return onMpvEvent('renderer-player-quit', () => cb());
};

const rendererError = (cb: (data: string) => void) => {
    return onMpvEvent('renderer-player-error', (data: string) => cb(data));
};

const rendererPlayerFallback = (cb: (data: boolean) => void) => {
    return onMpvEvent('renderer-player-fallback', (data: boolean) => cb(data));
};

const rendererMpvReconnect = (cb: () => void) => {
    return onMpvEvent('renderer-mpv-reconnect', () => cb());
};

export const mpvPlayer = {
    autoNext,
    cleanup,
    currentTime,
    getAudioDevices,
    getCurrentTime,
    getMetadata,
    getStreamMetadata,
    initialize,
    isRunning,
    mute,
    next,
    pause,
    play,
    previous,
    quit,
    restart,
    seek,
    seekTo,
    setProperties,
    setQueue,
    setQueueNext,
    stop,
    updateMetadata,
    volume,
};

export const mpvPlayerListener = {
    rendererAutoNext,
    rendererCurrentTime,
    rendererError,
    rendererMpvReconnect,
    rendererNext,
    rendererNextAlbum,
    rendererPause,
    rendererPlay,
    rendererPlayerFallback,
    rendererPlayPause,
    rendererPrevious,
    rendererPreviousAlbum,
    rendererQuit,
    rendererSkipBackward,
    rendererSkipForward,
    rendererStop,
    rendererToggleRepeat,
    rendererToggleShuffle,
    rendererTrackEnded,
    rendererVolumeDown,
    rendererVolumeMute,
    rendererVolumeUp,
};

export type MpvPLayer = typeof mpvPlayer;
export type MpvPlayerListener = typeof mpvPlayerListener;

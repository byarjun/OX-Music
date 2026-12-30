import type { RefObject } from 'react';

import isElectron from 'is-electron';
import { useEffect, useImperativeHandle, useRef, useState } from 'react';

import { playerHandoff } from './player-handoff';

import { prefetchNextTrackAssets } from '/@/renderer/api/catalog/catalog-controller';
import { eventEmitter } from '/@/renderer/events/event-emitter';
import { usePlayerEvents } from '/@/renderer/features/player/audio-player/hooks/use-player-events';
import { getSongUrl } from '/@/renderer/features/player/audio-player/hooks/use-stream-url';
import { AudioPlayer, PlayerOnProgressProps } from '/@/renderer/features/player/audio-player/types';
import { useRadioStore } from '/@/renderer/features/radio/hooks/use-radio-player';
import { getMpvProperties } from '/@/renderer/features/settings/components/playback/mpv-properties';
import {
    setMpvInitialized,
    useMpvInitialized,
    usePlaybackSettings,
    usePlayerActions,
    usePlayerSong,
    usePlayerStore,
    useSettingsStore,
} from '/@/renderer/store';
import { logger } from '/@/renderer/utils/logger';
import { PlayerStatus } from '/@/shared/types/types';

export interface MpvPlayerEngineHandle extends AudioPlayer {}

interface MpvPlayerEngineProps {
    isMuted: boolean;
    isTransitioning: boolean;
    onEnded: () => void;
    onProgress: (e: PlayerOnProgressProps) => void;
    playerRef: RefObject<MpvPlayerEngineHandle | null>;
    playerStatus: PlayerStatus;
    preservePitch?: boolean;
    speed?: number;
    volume: number;
}

const mpvPlayer = isElectron() ? window.api.mpvPlayer : null;
const mpvPlayerListener = isElectron() ? window.api.mpvPlayerListener : null;

const PROGRESS_UPDATE_INTERVAL = 250;
let mpvQueueOpGeneration = 0;
let mpvNextInsertGeneration = 0;

export async function runMpvAutoNext(args: {
    getIsPlaying: () => boolean;
    getIsRadioActive: () => boolean;
    getPlayerData: () => {
        currentSong?: { _uniqueId?: string };
        nextSong?: { _uniqueId?: string };
    };
    isCurrentGeneration: (gen: number) => boolean;
    nextGeneration: () => number;
    onAutoNext: (nextSongUrl: string | undefined) => void;
    prefetchNext?: (song: any) => void;
    resolveSongUrl: (song: any) => Promise<string | undefined>;
}): Promise<boolean> {
    if (!args.getIsPlaying() || args.getIsRadioActive()) {
        return false;
    }
    const opGen = args.nextGeneration();
    const playerData = args.getPlayerData();
    const expectedCurrentUniqueId = playerData.currentSong?._uniqueId;
    const expectedNextUniqueId = playerData.nextSong?._uniqueId;
    args.prefetchNext?.(playerData.nextSong);
    const nextSongUrl = playerData.nextSong
        ? await args.resolveSongUrl(playerData.nextSong)
        : undefined;
    if (!args.isCurrentGeneration(opGen) || !args.getIsPlaying() || args.getIsRadioActive()) {
        return false;
    }
    const latest = args.getPlayerData();
    if (
        latest.currentSong?._uniqueId !== expectedCurrentUniqueId ||
        latest.nextSong?._uniqueId !== expectedNextUniqueId
    ) {
        return false;
    }
    args.onAutoNext(nextSongUrl);
    return true;
}

export async function runReplaceMpvQueue(args: {
    getIsRadioActive: () => boolean;
    getPlayerData: () => {
        currentSong?: { _uniqueId?: string };
        nextSong?: { _uniqueId?: string };
    };
    isCurrentGeneration: (gen: number) => boolean;
    nextGeneration: () => number;
    onSetQueue: (currentSongUrl: string | undefined, nextSongUrl: string | undefined) => void;
    prefetchNext?: (song: any) => void;
    resolveSongUrl: (song: any) => Promise<string | undefined>;
}): Promise<boolean> {
    if (args.getIsRadioActive()) {
        return false;
    }
    const opGen = args.nextGeneration();
    const playerData = args.getPlayerData();
    const expectedCurrentUniqueId = playerData.currentSong?._uniqueId;
    const currentSongUrl = playerData.currentSong
        ? await args.resolveSongUrl(playerData.currentSong)
        : undefined;
    if (!args.isCurrentGeneration(opGen) || args.getIsRadioActive()) {
        return false;
    }
    const latestAfterCurrent = args.getPlayerData();
    if (latestAfterCurrent.currentSong?._uniqueId !== expectedCurrentUniqueId) {
        return false;
    }
    const isDifferentNextSong = Boolean(
        playerData.nextSong && playerData.nextSong._uniqueId !== playerData.currentSong?._uniqueId,
    );
    args.prefetchNext?.(playerData.nextSong);
    const nextSongUrl = isDifferentNextSong
        ? await args.resolveSongUrl(playerData.nextSong!)
        : undefined;
    if (!args.isCurrentGeneration(opGen) || args.getIsRadioActive()) {
        return false;
    }
    const latestAfterNext = args.getPlayerData();
    if (latestAfterNext.currentSong?._uniqueId !== expectedCurrentUniqueId) {
        return false;
    }
    args.onSetQueue(currentSongUrl, nextSongUrl);
    return true;
}

export const MpvPlayerEngine = (props: MpvPlayerEngineProps) => {
    const {
        isMuted,
        isTransitioning,
        onEnded,
        onProgress,
        playerRef,
        playerStatus,
        preservePitch,
        speed,
        volume,
    } = props;

    const [internalVolume, setInternalVolume] = useState(volume / 100 || 0);
    const isInitialized = useMpvInitialized();
    const currentSong = usePlayerSong();

    const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const hasPopulatedQueueRef = useRef<boolean>(false);
    const isMountedRef = useRef<boolean>(true);
    const [initializationTick, setInitializationTick] = useState(0);

    const { mpvAudioDeviceId, transcode } = usePlaybackSettings();
    const mpvExtraParameters = useSettingsStore((store) => store.playback.mpvExtraParameters);
    const mpvProperties = useSettingsStore((store) => store.playback.mpvProperties);
    const [reloadTrigger, setReloadTrigger] = useState(0);

    useEffect(() => {
        const handleMpvReload = () => {
            setMpvInitialized(false);
            setReloadTrigger((prev) => prev + 1);
        };

        const handleMpvReconnect = () => {
            handleMpvReload();
        };

        eventEmitter.on('MPV_RELOAD', handleMpvReload);
        // The main process notifies us after the OS resumes from sleep, since the
        // stream mpv had open is likely on a now-dead connection.
        const unsubReconnect = mpvPlayerListener?.rendererMpvReconnect(handleMpvReconnect);

        return () => {
            eventEmitter.off('MPV_RELOAD', handleMpvReload);
            unsubReconnect?.();
        };
    }, []);

    // Start the mpv instance on startup
    useEffect(() => {
        isMountedRef.current = true;
        setMpvInitialized(false);
        let isCancelled = false;
        let pendingSeekTimer: null | ReturnType<typeof setTimeout> = null;

        const initializeMpv = async () => {
            // Always quit mpv first to ensure clean state, especially during HMR remounts
            const isRunning: boolean | undefined = await mpvPlayer?.isRunning();
            if (isCancelled) return;
            if (isRunning) {
                mpvPlayer?.quit();

                let attempts = 0;
                const maxAttempts = 20;
                while (attempts < maxAttempts) {
                    await new Promise((resolve) => setTimeout(resolve, 100));
                    if (isCancelled) return;
                    const stillRunning = await mpvPlayer?.isRunning();
                    if (isCancelled) return;
                    if (!stillRunning) {
                        break;
                    }
                    attempts++;
                }
            }

            if (isCancelled) return;

            // Reset initialization state
            hasPopulatedQueueRef.current = false;

            // Initialize mpv with fresh state
            const properties: Record<string, any> = {
                ...getMpvProperties(mpvProperties),
                'audio-pitch-correction': preservePitch === false ? 'no' : 'yes',
                speed: speed,
                volume: volume,
            };

            const extraParameters: string[] = [...mpvExtraParameters];

            const audioDevice = mpvAudioDeviceId?.trim() || 'auto';
            extraParameters.push(`--audio-device=${audioDevice}`);

            await mpvPlayer?.initialize({
                extraParameters,
                properties,
            });
            if (isCancelled) return;

            // Apply EQ and compressor filters after MPV has initialized
            const { compressor, equalizer } = useSettingsStore.getState().playback;
            const { buildMpvAudioFilters } =
                await import('/@/renderer/features/settings/components/playback/mpv-audio-filters');
            if (isCancelled) return;
            const filterStr = buildMpvAudioFilters(equalizer, compressor);
            if (filterStr) {
                mpvPlayer?.setProperties({ af: filterStr });
            }

            // After initialization, populate the queue if currentSrc is available
            // Don't override queue if radio is active
            const radioState = useRadioStore.getState();

            if (!radioState.currentStreamUrl) {
                const playerData = usePlayerStore.getState().getPlayerData();
                const expectedCurrentUniqueId = playerData.currentSong?._uniqueId;
                let currentSongUrl: string | undefined;
                let nextSongUrl: string | undefined;
                try {
                    currentSongUrl = playerData.currentSong
                        ? await getSongUrl(playerData.currentSong, transcode, true)
                        : undefined;
                    if (isCancelled) return;
                    prefetchNextTrackAssets(playerData.nextSong);
                    nextSongUrl = playerData.nextSong
                        ? await getSongUrl(playerData.nextSong, transcode, true)
                        : undefined;
                    if (isCancelled) return;
                } catch (err) {
                    logger.error('mpv re-init: getSongUrl failed, queue left unpopulated', {
                        error: err,
                    });
                }

                const latestData = usePlayerStore.getState().getPlayerData();
                if (
                    !isCancelled &&
                    !useRadioStore.getState().currentStreamUrl &&
                    latestData.currentSong?._uniqueId === expectedCurrentUniqueId &&
                    currentSongUrl &&
                    !hasPopulatedQueueRef.current &&
                    mpvPlayer
                ) {
                    const isDifferentNextSong = Boolean(
                        playerData.nextSong &&
                        playerData.nextSong._uniqueId !== playerData.currentSong?._uniqueId,
                    );
                    const safeNextSongUrl = isDifferentNextSong ? nextSongUrl : undefined;
                    const shouldPause =
                        usePlayerStore.getState().player.status !== PlayerStatus.PLAYING;
                    mpvPlayer.setQueue(currentSongUrl, safeNextSongUrl, shouldPause);
                    hasPopulatedQueueRef.current = true;
                    let seekToAfterInit = -1;
                    if (playerHandoff.pendingLocalSeek > 0 && isMountedRef.current) {
                        seekToAfterInit = playerHandoff.pendingLocalSeek;
                        playerHandoff.pendingLocalSeek = -1;
                    }
                    await new Promise((r) => setTimeout(r, 400));
                    if (!isCancelled && isMountedRef.current) {
                        setInitializationTick((t) => t + 1);
                        if (seekToAfterInit > 0) {
                            pendingSeekTimer = setTimeout(() => {
                                pendingSeekTimer = null;
                                if (!isCancelled && isMountedRef.current) {
                                    mpvPlayer?.seekTo(seekToAfterInit);
                                }
                            }, 800);
                        }
                    }
                }
            }

            if (!isCancelled) {
                setMpvInitialized(true);
            }
        };

        // Guard against an unhandled rejection (e.g. a failed getSongUrl / initialize
        // call); the player simply stays uninitialized and a reload can retry.
        initializeMpv().catch(() => undefined);

        return () => {
            isCancelled = true;
            isMountedRef.current = false;
            mpvQueueOpGeneration += 1;
            mpvNextInsertGeneration += 1;
            if (pendingSeekTimer) {
                clearTimeout(pendingSeekTimer);
                pendingSeekTimer = null;
            }
            // Quit mpv on unmount
            mpvPlayer?.quit();
            setMpvInitialized(false);
            hasPopulatedQueueRef.current = false;
        };
        // Note: volume, speed, preservePitch, and transcode are intentionally not in dependencies.
        // Volume speed, and preservePitch changes are handled by separate useEffects below to avoid
        // reinitializing the entire player. Transcode changes are handled by queue
        // update callbacks in usePlayerEvents.
        // reloadTrigger is included to allow manual reload via MPV_RELOAD event.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mpvExtraParameters, mpvProperties, mpvAudioDeviceId, reloadTrigger]);

    // Update volume
    useEffect(() => {
        if (!mpvPlayer || !isInitialized) {
            return;
        }

        const vol = volume / 100 || 0;
        queueMicrotask(() => {
            setInternalVolume(vol);
        });
        mpvPlayer.volume(volume);
    }, [isInitialized, volume]);

    // Update mute status
    useEffect(() => {
        if (!mpvPlayer || !isInitialized) {
            return;
        }

        mpvPlayer.mute(isMuted);
    }, [isInitialized, isMuted]);

    // Update speed/playback rate
    useEffect(() => {
        if (!mpvPlayer || !isInitialized) {
            return;
        }

        if (!speed) {
            return;
        }

        mpvPlayer.setProperties({ speed });
    }, [isInitialized, speed]);

    // Update pitch correction status
    useEffect(() => {
        if (!mpvPlayer || !isInitialized) {
            return;
        }

        if (preservePitch === false) {
            mpvPlayer.setProperties({ 'audio-pitch-correction': 'no' });
        } else {
            mpvPlayer.setProperties({ 'audio-pitch-correction': 'yes' });
        }
    }, [isInitialized, preservePitch]);

    // Handle play/pause status
    useEffect(() => {
        if (!mpvPlayer || !isInitialized) {
            return;
        }

        if (playerStatus === PlayerStatus.PLAYING) {
            mpvPlayer.play();
        } else {
            mpvPlayer.pause();
        }
    }, [initializationTick, isInitialized, playerStatus]);

    const hasCurrentSong = !!currentSong?.id;

    // Set up progress tracking
    useEffect(() => {
        if (progressIntervalRef.current) {
            clearInterval(progressIntervalRef.current);
        }
        if (!hasCurrentSong) {
            return;
        }
        let cancelled = false;

        if (playerStatus !== PlayerStatus.PLAYING) {
            return;
        }

        const updateProgress = async () => {
            if (!mpvPlayer || cancelled) {
                return;
            }

            try {
                const time = await mpvPlayer.getCurrentTime();
                if (time !== undefined && !cancelled) {
                    onProgress({
                        played: time / (time + 10),
                        playedSeconds: time,
                    });
                }
            } catch {
                // Catch
            }
        };
        progressIntervalRef.current = setInterval(updateProgress, PROGRESS_UPDATE_INTERVAL);
        updateProgress();
        return () => {
            cancelled = true;
            if (progressIntervalRef.current) {
                clearInterval(progressIntervalRef.current);
                progressIntervalRef.current = null;
            }
        };
    }, [hasCurrentSong, isTransitioning, onProgress, playerStatus]);

    const { mediaAutoNext } = usePlayerActions();
    const lastEndedRef = useRef<{ ts: number; uniqueId: null | string }>({
        ts: 0,
        uniqueId: null,
    });

    useEffect(() => {
        if (!mpvPlayerListener) {
            return;
        }

        const shouldIgnoreDuplicateEnd = (uniqueId: null | string) => {
            const now = Date.now();
            if (
                uniqueId &&
                lastEndedRef.current.uniqueId === uniqueId &&
                now - lastEndedRef.current.ts < 500
            ) {
                return true;
            }
            lastEndedRef.current = { ts: now, uniqueId };
            return false;
        };

        const handleOnAutoNext = () => {
            const activeUniqueId = usePlayerStore.getState().getCurrentSong()?._uniqueId ?? null;
            if (shouldIgnoreDuplicateEnd(activeUniqueId)) return;
            mediaAutoNext();
            handleMpvAutoNext(transcode);
        };

        const handleTrackEnded = () => {
            const store = usePlayerStore.getState();
            // mpv often emits `stopped` before this event, which already set STOPPED
            // via mediaStop. Still run mediaAutoNext so end-of-queue seek/reset runs.
            if (
                store.player.status !== PlayerStatus.PLAYING &&
                store.player.status !== PlayerStatus.STOPPED
            ) {
                return;
            }
            const activeUniqueId = store.getCurrentSong()?._uniqueId ?? null;
            if (shouldIgnoreDuplicateEnd(activeUniqueId)) return;

            mediaAutoNext();
        };

        const unsubAutoNext = mpvPlayerListener.rendererAutoNext(handleOnAutoNext);
        const unsubTrackEnded = mpvPlayerListener.rendererTrackEnded(handleTrackEnded);

        return () => {
            unsubAutoNext();
            unsubTrackEnded();
        };
    }, [mediaAutoNext, onEnded, transcode]);

    usePlayerEvents(
        {
            onMediaNext: () => {
                replaceMpvQueue(transcode);
            },
            onMediaPrev: () => {
                replaceMpvQueue(transcode);
            },
            onNextSongInsertion: async (song) => {
                const radioState = useRadioStore.getState();

                if (radioState.currentStreamUrl) {
                    return;
                }

                const insertGen = ++mpvNextInsertGeneration;
                const expectedUniqueId = song?._uniqueId;
                prefetchNextTrackAssets(song);
                const nextSongUrl = song ? await getSongUrl(song, transcode, true) : undefined;
                if (
                    insertGen !== mpvNextInsertGeneration ||
                    useRadioStore.getState().currentStreamUrl
                ) {
                    return;
                }
                const latestNext = usePlayerStore.getState().getPlayerData().nextSong;
                if (expectedUniqueId && latestNext?._uniqueId !== expectedUniqueId) {
                    return;
                }
                mpvPlayer?.setQueueNext(nextSongUrl);
            },
            onPlayerPlay: () => {
                replaceMpvQueue(transcode);
            },
            onQueueCleared: () => {},
            onQueueRestored: () => {
                replaceMpvQueue(transcode);
            },
        },
        [transcode],
    );

    useImperativeHandle<MpvPlayerEngineHandle, MpvPlayerEngineHandle>(playerRef, () => ({
        decreaseVolume(by: number) {
            const newVol = Math.max(0, internalVolume - by / 100);
            setInternalVolume(newVol);
            if (mpvPlayer) {
                mpvPlayer.volume(newVol * 100);
            }
        },
        increaseVolume(by: number) {
            const newVol = Math.min(1, internalVolume + by / 100);
            setInternalVolume(newVol);
            if (mpvPlayer) {
                mpvPlayer.volume(newVol * 100);
            }
        },
        pause() {
            if (mpvPlayer) {
                mpvPlayer.pause();
            }
        },
        play() {
            if (mpvPlayer) {
                mpvPlayer.play();
            }
        },
        seekTo(seekTo: number) {
            if (mpvPlayer) {
                mpvPlayer.seekTo(seekTo);
            }
        },
        setVolume(vol: number) {
            const volDecimal = vol / 100 || 0;
            setInternalVolume(volDecimal);
            if (mpvPlayer) {
                mpvPlayer.volume(vol);
            }
        },
    }));

    return <div id="mpv-player-engine" style={{ display: 'none' }} />;
};

MpvPlayerEngine.displayName = 'MpvPlayerEngine';

async function handleMpvAutoNext(transcode: {
    bitrate?: number | undefined;
    enabled: boolean;
    format?: string | undefined;
}) {
    await runMpvAutoNext({
        getIsPlaying: () => usePlayerStore.getState().player?.status === PlayerStatus.PLAYING,
        getIsRadioActive: () => Boolean(useRadioStore.getState().currentStreamUrl),
        getPlayerData: () => usePlayerStore.getState().getPlayerData(),
        isCurrentGeneration: (gen) => gen === mpvQueueOpGeneration,
        nextGeneration: () => ++mpvQueueOpGeneration,
        onAutoNext: (nextSongUrl) => {
            mpvPlayer?.autoNext(nextSongUrl);
        },
        prefetchNext: prefetchNextTrackAssets,
        resolveSongUrl: (song) => getSongUrl(song, transcode, true),
    });
}

async function replaceMpvQueue(transcode: {
    bitrate?: number | undefined;
    enabled: boolean;
    format?: string | undefined;
}) {
    await runReplaceMpvQueue({
        getIsRadioActive: () => Boolean(useRadioStore.getState().currentStreamUrl),
        getPlayerData: () => usePlayerStore.getState().getPlayerData(),
        isCurrentGeneration: (gen) => gen === mpvQueueOpGeneration,
        nextGeneration: () => ++mpvQueueOpGeneration,
        onSetQueue: (currentSongUrl, nextSongUrl) => {
            mpvPlayer?.setQueue(currentSongUrl, nextSongUrl, false);
        },
        prefetchNext: prefetchNextTrackAssets,
        resolveSongUrl: (song) => getSongUrl(song, transcode, true),
    });
}

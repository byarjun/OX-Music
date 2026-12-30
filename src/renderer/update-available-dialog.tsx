import type { AppUpdateState } from '/@/shared/types/types';

import clsx from 'clsx';
import isElectron from 'is-electron';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './update-available-dialog.module.css';

import {
    formatUpdateProgress,
    OPEN_UPDATE_DIALOG_EVENT,
    useAppUpdater,
} from '/@/renderer/hooks/use-app-updater';
import { Button } from '/@/shared/components/button/button';
import { Icon } from '/@/shared/components/icon/icon';
import { Modal } from '/@/shared/components/modal/modal';
import { Progress } from '/@/shared/components/progress/progress';
import { Stack } from '/@/shared/components/stack/stack';
import { Text } from '/@/shared/components/text/text';

export const UPDATE_REMIND_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const UPDATE_SNOOZE_STORAGE_KEY = 'update_snooze';

interface UpdateSnoozeState {
    at: number;
    version: string;
}

export function getRemainingSnoozeMs(version: string, now = Date.now()): number {
    const snooze = readUpdateSnooze();
    if (!snooze || snooze.version !== version) {
        return 0;
    }
    return Math.max(0, snooze.at + UPDATE_REMIND_INTERVAL_MS - now);
}

export function shouldAutoOpenAfterDownload(version: string, now = Date.now()): boolean {
    if (!version) {
        return true;
    }
    return getRemainingSnoozeMs(version, now) <= 0;
}

function clearUpdateSnooze(): void {
    try {
        localStorage.removeItem(UPDATE_SNOOZE_STORAGE_KEY);
    } catch {
        // Ignore storage unavailability
    }
}

function readUpdateSnooze(): null | UpdateSnoozeState {
    try {
        const raw = localStorage.getItem(UPDATE_SNOOZE_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<UpdateSnoozeState>;
        if (typeof parsed.version !== 'string' || typeof parsed.at !== 'number') {
            return null;
        }
        return { at: parsed.at, version: parsed.version };
    } catch {
        return null;
    }
}

function writeUpdateSnooze(version: string, at = Date.now()): void {
    try {
        const payload: UpdateSnoozeState = { at, version };
        localStorage.setItem(UPDATE_SNOOZE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // Ignore storage unavailability
    }
}

export const UpdateAvailableDialog = () => {
    const [opened, setOpened] = useState(false);
    const [minimized, setMinimized] = useState(false);
    const [snoozeTick, setSnoozeTick] = useState(0);
    const { t } = useTranslation();

    const isWindowsStoreBuild = isElectron() && Boolean(window.api.utils?.isWindowsStore?.());
    const isInteractive = !isWindowsStoreBuild && isElectron();
    const { checkForUpdates, downloadUpdate, installUpdate, state } = useAppUpdater();
    const remindTimerRef = useRef<null | ReturnType<typeof setTimeout>>(null);

    const effectiveState = state;
    const prevStatusRef = useRef<AppUpdateState['status']>(effectiveState.status);

    const targetVersion = isInteractive
        ? (effectiveState.downloadedVersion ??
          effectiveState.availableVersion ??
          effectiveState.currentVersion)
        : '';
    const hasPromptableUpdate = isInteractive
        ? Boolean(
              (state.status === 'available' && state.availableVersion) ||
              (state.status === 'downloaded' && state.downloadedVersion),
          )
        : false;

    const schedulePrompt = useCallback((nextVersion: string) => {
        if (remindTimerRef.current) {
            clearTimeout(remindTimerRef.current);
            remindTimerRef.current = null;
        }

        const remainingMs = getRemainingSnoozeMs(nextVersion);
        if (remainingMs <= 0) {
            setOpened(true);
            return;
        }

        remindTimerRef.current = setTimeout(() => {
            remindTimerRef.current = null;
            setOpened(true);
        }, remainingMs);
    }, []);

    useEffect(() => {
        return () => {
            if (remindTimerRef.current) {
                clearTimeout(remindTimerRef.current);
                remindTimerRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        if (!isInteractive) return undefined;

        const handleOpenDialog = () => {
            setMinimized(false);
            setOpened(true);
        };

        window.addEventListener(OPEN_UPDATE_DIALOG_EVENT, handleOpenDialog);
        return () => {
            window.removeEventListener(OPEN_UPDATE_DIALOG_EVENT, handleOpenDialog);
        };
    }, [isInteractive]);

    useEffect(() => {
        if (isWindowsStoreBuild || minimized || !hasPromptableUpdate || !targetVersion || opened) {
            return undefined;
        }

        schedulePrompt(targetVersion);

        const handleWake = () => {
            if (typeof document !== 'undefined' && document.hidden) {
                return;
            }
            schedulePrompt(targetVersion);
        };

        window.addEventListener('focus', handleWake);
        document.addEventListener('visibilitychange', handleWake);
        return () => {
            window.removeEventListener('focus', handleWake);
            document.removeEventListener('visibilitychange', handleWake);
        };
    }, [
        hasPromptableUpdate,
        isWindowsStoreBuild,
        minimized,
        opened,
        schedulePrompt,
        snoozeTick,
        targetVersion,
    ]);

    const isInstalling = isInteractive && effectiveState.status === 'installing';
    const isDownloading = isInteractive && effectiveState.status === 'downloading';
    const isChecking = isInteractive && effectiveState.status === 'checking';
    const isDownloaded = isInteractive && effectiveState.status === 'downloaded';
    const isError = isInteractive && effectiveState.status === 'error';
    const progressPercent = Math.min(100, Math.max(0, effectiveState.progress?.percent ?? 0));

    useEffect(() => {
        const prevStatus = prevStatusRef.current;
        prevStatusRef.current = effectiveState.status;

        if (prevStatus === 'downloading' && effectiveState.status === 'downloaded') {
            setMinimized(false);
            if (!shouldAutoOpenAfterDownload(targetVersion)) {
                return;
            }
            setOpened(true);
        }
    }, [effectiveState.status, targetVersion]);

    const handleLater = () => {
        if (isInstalling) {
            return;
        }

        setMinimized(false);
        setOpened(false);

        if (targetVersion) {
            writeUpdateSnooze(targetVersion);
        }

        setSnoozeTick((tick) => tick + 1);
    };

    const handleMinimize = () => {
        if (isInstalling) {
            return;
        }
        setOpened(false);
        setMinimized(true);
    };

    const handleClose = () => {
        if (isDownloading) {
            handleMinimize();
            return;
        }
        handleLater();
    };

    const handleReopenFromCorner = () => {
        setMinimized(false);
        setOpened(true);
    };

    const handleInstall = () => {
        clearUpdateSnooze();

        if (effectiveState.status === 'downloaded') {
            void installUpdate();
            return;
        }

        void downloadUpdate();
    };

    const handleRetry = () => {
        clearUpdateSnooze();
        if (state.availableVersion) {
            void downloadUpdate();
        } else {
            void checkForUpdates();
        }
    };

    let heading = 'Update available';
    let subtitle = 'A new version is ready to install.';
    let iconName: 'check' | 'download' | 'refresh' = 'download';

    if (isDownloaded) {
        heading = 'Ready to restart';
        subtitle = 'Update downloaded. Restart now to apply it.';
        iconName = 'check';
    } else if (isDownloading) {
        heading = 'Downloading update';
        subtitle = 'Close this window to keep using OX Music.';
    } else if (isInstalling) {
        heading = 'Restarting OX Music';
        subtitle = 'Applying update...';
    } else if (isError) {
        heading = 'Update failed';
        subtitle = effectiveState.error || 'Could not complete the update.';
        iconName = 'refresh';
    }

    const showCornerWidget =
        !opened &&
        minimized &&
        isInteractive &&
        (isDownloading || isDownloaded || isInstalling || isError);

    const modalHandlers = {
        close: handleClose,
        open: handleReopenFromCorner,
        toggle: () => (opened ? handleClose() : handleReopenFromCorner()),
    };

    if (isWindowsStoreBuild) {
        return null;
    }

    return (
        <>
            <Modal
                classNames={{
                    body: styles.body,
                    content: styles.content,
                }}
                closeOnClickOutside={!isInstalling}
                closeOnEscape={!isInstalling}
                handlers={modalHandlers}
                opened={opened}
                size={380}
                withCloseButton={false}
            >
                {!isInstalling && (
                    <button
                        aria-label={isDownloading ? 'Minimize update to corner' : 'Close'}
                        className={styles.closeButton}
                        onClick={handleClose}
                        title={isDownloading ? 'Minimize to corner' : 'Close'}
                        type="button"
                    >
                        <Icon icon="x" size="sm" />
                    </button>
                )}

                <Stack align="center" gap="md">
                    <div className={clsx(styles.iconBadge, isError && styles.iconBadgeError)}>
                        <Icon icon={iconName} size="xl" />
                    </div>

                    <Stack align="center" gap={6}>
                        <Text fw={700} size="lg" ta="center">
                            {heading}
                        </Text>
                        {targetVersion && (
                            <div className={styles.versionPill}>
                                {isInteractive && (
                                    <>
                                        <span>v{effectiveState.currentVersion}</span>
                                        <span aria-hidden="true" className={styles.versionArrow}>
                                            →
                                        </span>
                                    </>
                                )}
                                <span>v{targetVersion.replace(/^v/, '')}</span>
                            </div>
                        )}
                    </Stack>

                    <Text c={isError ? 'red' : undefined} isMuted={!isError} size="sm" ta="center">
                        {subtitle}
                    </Text>

                    {isDownloading && effectiveState.progress && (
                        <Stack gap={6} w="100%">
                            <Progress radius="xl" size="sm" value={progressPercent} w="100%" />
                            <Text isMuted size="xs" ta="center">
                                {formatUpdateProgress(effectiveState.progress)}
                            </Text>
                        </Stack>
                    )}

                    <div className={styles.actions}>
                        <Button
                            disabled={isInstalling}
                            fullWidth
                            onClick={isDownloading ? handleMinimize : handleLater}
                            radius="xl"
                            size="sm"
                            variant="default"
                        >
                            {isDownloading ? 'Minimize' : 'Later'}
                        </Button>

                        {!isInteractive && (
                            <Button
                                component="a"
                                fullWidth
                                href="https://github.com/byarjun/OX-Music/releases/latest"
                                onClick={handleLater}
                                radius="xl"
                                size="sm"
                                target="_blank"
                                variant="filled"
                            >
                                Install
                            </Button>
                        )}

                        {isInteractive && !isError && !isDownloading && !isChecking && (
                            <Button
                                disabled={isInstalling}
                                fullWidth
                                loading={isInstalling}
                                onClick={handleInstall}
                                radius="xl"
                                size="sm"
                                variant="filled"
                            >
                                {isInstalling
                                    ? 'Restarting...'
                                    : isDownloaded
                                      ? 'Restart'
                                      : 'Install'}
                            </Button>
                        )}

                        {isInteractive && (isDownloading || isChecking) && (
                            <Button
                                disabled
                                fullWidth
                                loading
                                radius="xl"
                                size="sm"
                                variant="filled"
                            >
                                {isDownloading ? 'Downloading...' : 'Checking...'}
                            </Button>
                        )}

                        {isInteractive && isError && (
                            <Button
                                fullWidth
                                onClick={handleRetry}
                                radius="xl"
                                size="sm"
                                variant="filled"
                            >
                                {t('common.retry')}
                            </Button>
                        )}
                    </div>
                </Stack>
            </Modal>

            {showCornerWidget && (
                <aside aria-live="polite" className={styles.cornerWidget}>
                    <div className={styles.cornerHeader}>
                        <button
                            className={styles.cornerMainBtn}
                            onClick={handleReopenFromCorner}
                            type="button"
                        >
                            <div
                                className={clsx(
                                    styles.cornerIcon,
                                    isError && styles.iconBadgeError,
                                )}
                            >
                                <Icon icon={iconName} size="sm" />
                            </div>
                            <div className={styles.cornerMeta}>
                                <span className={styles.cornerTitle}>{heading}</span>
                                {targetVersion && (
                                    <span className={styles.cornerSub}>
                                        v{targetVersion.replace(/^v/, '')}
                                    </span>
                                )}
                            </div>
                        </button>
                        {!isInstalling && (
                            <button
                                aria-label="Dismiss update status"
                                className={styles.cornerDismissBtn}
                                onClick={handleLater}
                                title="Dismiss"
                                type="button"
                            >
                                <Icon icon="x" size="xs" />
                            </button>
                        )}
                    </div>

                    {isDownloading && effectiveState.progress && (
                        <button
                            className={styles.cornerProgressBtn}
                            onClick={handleReopenFromCorner}
                            type="button"
                        >
                            <Progress radius="xl" size="xs" value={progressPercent} w="100%" />
                            <span className={styles.cornerProgressText}>
                                {formatUpdateProgress(effectiveState.progress)}
                            </span>
                        </button>
                    )}

                    {(isDownloaded || isInstalling) && (
                        <div className={styles.cornerActionRow}>
                            <Button
                                disabled={isInstalling}
                                fullWidth
                                loading={isInstalling}
                                onClick={handleInstall}
                                radius="xl"
                                size="compact-sm"
                                variant="filled"
                            >
                                {isInstalling ? 'Restarting...' : 'Restart'}
                            </Button>
                        </div>
                    )}

                    {isError && (
                        <div className={styles.cornerActionRow}>
                            <Button
                                fullWidth
                                onClick={handleRetry}
                                radius="xl"
                                size="compact-sm"
                                variant="filled"
                            >
                                {t('common.retry')}
                            </Button>
                        </div>
                    )}
                </aside>
            )}
        </>
    );
};

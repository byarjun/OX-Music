import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('/@/renderer/hooks/use-app-updater', () => ({
    formatUpdateProgress: () => '',
    OPEN_UPDATE_DIALOG_EVENT: 'ox:open-update-dialog',
    useAppUpdater: () => ({
        checkForUpdates: vi.fn(),
        downloadUpdate: vi.fn(),
        installUpdate: vi.fn(),
        state: {
            availableVersion: null,
            currentVersion: '1.0.0',
            downloadedVersion: null,
            error: null,
            isBetaBuild: false,
            progress: null,
            provider: 'github',
            status: 'idle',
        },
    }),
}));
vi.mock('/@/shared/components/button/button', () => ({ Button: () => null }));
vi.mock('/@/shared/components/icon/icon', () => ({ Icon: () => null }));
vi.mock('/@/shared/components/modal/modal', () => ({ Modal: () => null }));
vi.mock('/@/shared/components/progress/progress', () => ({ Progress: () => null }));
vi.mock('/@/shared/components/stack/stack', () => ({ Stack: () => null }));
vi.mock('/@/shared/components/text/text', () => ({ Text: () => null }));

import {
    getRemainingSnoozeMs,
    shouldAutoOpenAfterDownload,
    UPDATE_REMIND_INTERVAL_MS,
    UPDATE_SNOOZE_STORAGE_KEY,
} from '../src/renderer/update-available-dialog';

describe('UpdateAvailableDialog 6-hour snooze helpers', () => {
    const store = new Map<string, string>();

    beforeEach(() => {
        store.clear();
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => store.get(key) ?? null,
            removeItem: (key: string) => {
                store.delete(key);
            },
            setItem: (key: string, value: string) => {
                store.set(key, value);
            },
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('opens immediately when no snooze is stored or storage is malformed', () => {
        const now = 1_700_000_000_000;
        expect(getRemainingSnoozeMs('1.0.1', now)).toBe(0);
        expect(shouldAutoOpenAfterDownload('1.0.1', now)).toBe(true);

        store.set(UPDATE_SNOOZE_STORAGE_KEY, '{not-json');
        expect(getRemainingSnoozeMs('1.0.1', now)).toBe(0);
        expect(shouldAutoOpenAfterDownload('1.0.1', now)).toBe(true);
    });

    it('respects an active 6-hour snooze when background download finishes', () => {
        const snoozedAt = 1_700_000_000_000;
        store.set(UPDATE_SNOOZE_STORAGE_KEY, JSON.stringify({ at: snoozedAt, version: '1.0.1' }));

        expect(getRemainingSnoozeMs('1.0.1', snoozedAt + 1_000)).toBe(
            UPDATE_REMIND_INTERVAL_MS - 1_000,
        );
        expect(shouldAutoOpenAfterDownload('1.0.1', snoozedAt + 1_000)).toBe(false);
        expect(
            shouldAutoOpenAfterDownload('1.0.1', snoozedAt + UPDATE_REMIND_INTERVAL_MS - 1),
        ).toBe(false);
    });

    it('opens once the 6-hour snooze expires or for a newer version', () => {
        const snoozedAt = 1_700_000_000_000;
        store.set(UPDATE_SNOOZE_STORAGE_KEY, JSON.stringify({ at: snoozedAt, version: '1.0.1' }));

        expect(getRemainingSnoozeMs('1.0.1', snoozedAt + UPDATE_REMIND_INTERVAL_MS)).toBe(0);
        expect(shouldAutoOpenAfterDownload('1.0.1', snoozedAt + UPDATE_REMIND_INTERVAL_MS)).toBe(
            true,
        );
        expect(getRemainingSnoozeMs('1.0.2', snoozedAt + 1_000)).toBe(0);
        expect(shouldAutoOpenAfterDownload('1.0.2', snoozedAt + 1_000)).toBe(true);
    });
});

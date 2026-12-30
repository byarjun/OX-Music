import { beforeEach, describe, expect, it, vi } from 'vitest';

const handleCalls: string[] = [];
const registeredChannels = new Set<string>();

vi.mock('electron', () => ({
    app: {
        getVersion: () => '1.0.5',
        isPackaged: true,
        quit: vi.fn(),
    },
    ipcMain: {
        // Mirror Electron: handle() channels are NOT included in eventNames().
        eventNames: () => [],
        handle: vi.fn((channel: string) => {
            if (registeredChannels.has(channel)) {
                throw new Error(`Attempted to register a second handler for '${channel}'`);
            }
            registeredChannels.add(channel);
            handleCalls.push(channel);
        }),
    },
}));

vi.mock('electron-updater', () => ({
    AppImageUpdater: class {},
    autoUpdater: { on: vi.fn() },
    MacUpdater: class {},
    NsisUpdater: class {},
}));

vi.mock('/@/main/env', () => ({
    isWindowsStore: () => false,
}));
vi.mock('/@/main/features/core/settings', () => ({
    store: { delete: vi.fn(), get: vi.fn(), set: vi.fn() },
}));
vi.mock('/@/main/features/core/updater/deb-updater', () => ({
    installLinuxDebViaPolkit: vi.fn(),
    isLinuxDebInstall: () => false,
}));
vi.mock('/@/main/logger', () => ({
    default: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock('/@/main/utils', () => ({
    isLinux: () => true,
    isMacOS: () => false,
    isWindows: () => false,
}));

import { createUpdaterController } from '../src/main/features/core/updater';
import { performAppRestart } from '../src/main/lifecycle';

describe('Group 2 window reopen and AppImage restart fixes', () => {
    beforeEach(() => {
        handleCalls.length = 0;
        registeredChannels.clear();
    });

    it('registers updater ipcMain.handle channels only once across repeated registerIpcHandlers calls', () => {
        const controller = createUpdaterController({
            currentVersion: '1.0.5',
            getMainWindow: () => null,
            onBeforeInstall: vi.fn(),
            onInstallAborted: vi.fn(),
        });

        expect(() => controller.registerIpcHandlers()).not.toThrow();
        expect(() => controller.registerIpcHandlers()).not.toThrow();
        expect(handleCalls).toEqual([
            'app-check-for-updates',
            'app-download-update',
            'app-install-update',
            'app-get-update-state',
        ]);
    });

    it('calls relaunch strictly before exit(0) for Linux AppImage restart', () => {
        const order: string[] = [];
        const appApi = {
            exit: vi.fn((code?: number) => {
                order.push(`exit:${code ?? 'none'}`);
            }),
            relaunch: vi.fn(() => {
                order.push('relaunch');
            }),
        };

        performAppRestart(
            appApi,
            ['/tmp/.mount/ox-music', '--flag'],
            '/home/user/Apps/OX-Music.AppImage',
        );

        expect(order).toEqual(['relaunch', 'exit:0']);
        expect(appApi.relaunch).toHaveBeenCalledWith({
            args: ['--flag', '--appimage-extract-and-run'],
            execPath: '/home/user/Apps/OX-Music.AppImage',
        });
    });

    it('calls relaunch strictly before exit(0) for standard restarts', () => {
        const order: string[] = [];
        const appApi = {
            exit: vi.fn((code?: number) => {
                order.push(`exit:${code ?? 'none'}`);
            }),
            relaunch: vi.fn(() => {
                order.push('relaunch');
            }),
        };

        performAppRestart(appApi, ['/opt/OX Music/ox-music']);

        expect(order).toEqual(['relaunch', 'exit:0']);
        expect(appApi.relaunch).toHaveBeenCalledWith();
    });
});

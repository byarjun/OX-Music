import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
    mockAutoUpdater,
    mockDebInstall,
    mockElectronAutoUpdater,
    mockEnv,
    mockQuit,
    mockRelaunch,
    mockStoreData,
    MockUpdater,
} = await vi.hoisted(async () => {
    const { EventEmitter } = await import('node:events');

    class HoistedMockUpdater extends EventEmitter {
        allowDowngrade = false;
        allowPrerelease = false;
        autoDownload = false;
        autoInstallOnAppQuit = false;
        autoRunAppAfterInstall = false;
        channel = 'latest';
        checkForUpdates = vi.fn(async () => null);
        checkForUpdatesAndNotify = vi.fn(async () => null);
        disableDifferentialDownload = false;
        downloadedUpdateHelper = { file: '/tmp/ox-music_1.0.6_amd64.deb' };
        downloadUpdate = vi.fn();
        forceDevUpdateConfig = false;
        logger: unknown = null;
        quitAndInstall = vi.fn();
        setFeedURL = vi.fn();
    }

    return {
        mockAutoUpdater: new HoistedMockUpdater(),
        mockDebInstall: {
            installLinuxDebViaPolkit: vi.fn(async () => ({ ok: true })),
            isDeb: false,
            resolvePendingDebPath: vi.fn(
                () => '/home/user/.cache/ox-music-updater/pending/ox-music_1.0.6_amd64.deb',
            ),
        },
        mockElectronAutoUpdater: new EventEmitter(),
        mockEnv: { linux: true, mac: false },
        mockQuit: vi.fn(),
        mockRelaunch: vi.fn(),
        mockStoreData: new Map<string, unknown>(),
        MockUpdater: HoistedMockUpdater,
    };
});

vi.mock('electron', () => ({
    app: {
        isPackaged: true,
        quit: mockQuit,
        relaunch: mockRelaunch,
    },
    autoUpdater: mockElectronAutoUpdater,
    ipcMain: {
        eventNames: () => [],
        handle: vi.fn(),
    },
}));
vi.mock('electron-updater', () => ({
    AppImageUpdater: MockUpdater,
    autoUpdater: mockAutoUpdater,
    MacUpdater: MockUpdater,
    NsisUpdater: MockUpdater,
}));
vi.mock('/@/main/env', () => ({
    disableAutoUpdates: () => false,
    isLinux: () => mockEnv.linux,
    isMacOS: () => mockEnv.mac,
    isWindowsStore: () => false,
}));
vi.mock('/@/main/features/core/settings', () => ({
    store: {
        get: (key: string) => mockStoreData.get(key),
        set: (key: string, value: unknown) => {
            mockStoreData.set(key, value);
        },
    },
}));
vi.mock('../src/main/features/linux/deb-updater', () => ({
    installLinuxDebViaPolkit: mockDebInstall.installLinuxDebViaPolkit,
    isLinuxDebInstall: () => mockDebInstall.isDeb,
    resolvePendingDebPath: mockDebInstall.resolvePendingDebPath,
}));
vi.mock('/@/main/logger', () => ({
    autoUpdaterLogInterface: {
        debug: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
    },
    default: {
        debug: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
    },
}));

import {
    createUpdaterController,
    shouldAutoInstallOnAppQuit,
} from '../src/main/features/core/updater';

const readWorkflow = (name: string) =>
    readFileSync(resolve(process.cwd(), '.github/workflows', name), 'utf8');

describe('H3 workflows and updater lifecycle fixes', () => {
    beforeEach(() => {
        mockStoreData.clear();
        mockAutoUpdater.removeAllListeners();
        mockAutoUpdater.checkForUpdates.mockClear();
        mockAutoUpdater.checkForUpdatesAndNotify.mockClear();
        mockAutoUpdater.setFeedURL.mockClear();
        mockAutoUpdater.autoInstallOnAppQuit = false;
        mockAutoUpdater.channel = 'latest';
        mockAutoUpdater.allowPrerelease = false;
        mockDebInstall.installLinuxDebViaPolkit.mockClear();
        mockDebInstall.resolvePendingDebPath.mockClear();
        mockDebInstall.isDeb = false;
        mockEnv.linux = true;
        mockEnv.mac = false;
        mockQuit.mockClear();
        mockRelaunch.mockClear();
    });

    it('includes both report webhook secrets in all five publish workflows', () => {
        const workflows = [
            { file: 'publish.yml', minCount: 2 },
            { file: 'publish-windows.yml', minCount: 1 },
            { file: 'publish-linux.yml', minCount: 1 },
            { file: 'publish-beta.yml', minCount: 2 },
            { file: 'publish-store.yml', minCount: 1 },
        ];

        for (const { file, minCount } of workflows) {
            const content = readWorkflow(file);
            const feedbackMatches =
                content.match(
                    /FEEDBACK_WEBHOOK_SECRET:\s*\$\{\{\s*secrets\.FEEDBACK_WEBHOOK_SECRET\s*\}\}/g,
                ) ?? [];
            const lyricsMatches =
                content.match(
                    /LYRICS_REPORT_WEBHOOK_SECRET:\s*\$\{\{\s*secrets\.LYRICS_REPORT_WEBHOOK_SECRET\s*\}\}/g,
                ) ?? [];
            expect(feedbackMatches.length, `${file} FEEDBACK_WEBHOOK_SECRET`).toBe(minCount);
            expect(lyricsMatches.length, `${file} LYRICS_REPORT_WEBHOOK_SECRET`).toBe(minCount);
        }
    });

    it('prepares and reuses one draft release before parallel platform jobs in publish.yml', () => {
        const content = readWorkflow('publish.yml');
        expect(content).toContain('prepare:');
        expect(content).toContain('gh release view "$TAG" --json isDraft');
        expect(content).toContain('gh release create "$TAG"');
        expect(content).toContain('refusing to overwrite');
        expect(content).toMatch(/publish:\s+needs:\s*prepare/);
        expect(content).toMatch(/checksums:\s+needs:\s*\[prepare,\s*publish\]/);
        expect(content).toContain('RELEASE_TAG: ${{ needs.prepare.outputs.tag }}');
    });

    it('resets stale beta channel to latest on launch for stable builds and preserves beta builds', async () => {
        mockStoreData.set('release_channel', 'beta');
        const stable = createUpdaterController({
            currentVersion: '1.0.5',
            getMainWindow: () => null,
            onBeforeInstall: vi.fn(),
        });
        stable.startOnLaunch();
        expect(mockStoreData.get('release_channel')).toBe('latest');
        expect(mockAutoUpdater.channel).toBe('latest');
        expect(mockAutoUpdater.allowPrerelease).toBe(false);
        expect(mockAutoUpdater.setFeedURL).not.toHaveBeenCalled();

        // Beta build keeps beta channel
        mockStoreData.set('release_channel', 'latest');
        const beta = createUpdaterController({
            currentVersion: '1.1.0-beta.1',
            getMainWindow: () => null,
            onBeforeInstall: vi.fn(),
        });
        beta.startOnLaunch();
        await Promise.resolve();
        expect(mockStoreData.get('release_channel')).toBe('beta');
        expect(mockAutoUpdater.channel).toBe('beta');
        expect(mockAutoUpdater.allowPrerelease).toBe(true);
    });

    it('enables autoInstallOnAppQuit for Linux AppImage and macOS, disables for Linux deb and Windows', () => {
        // Linux AppImage
        mockEnv.linux = true;
        mockEnv.mac = false;
        mockDebInstall.isDeb = false;
        expect(shouldAutoInstallOnAppQuit()).toBe(true);

        const appImage = createUpdaterController({
            currentVersion: '1.0.5',
            getMainWindow: () => null,
            onBeforeInstall: vi.fn(),
        });
        appImage.startOnLaunch();
        expect(mockAutoUpdater.autoInstallOnAppQuit).toBe(true);

        // Linux .deb
        mockDebInstall.isDeb = true;
        expect(shouldAutoInstallOnAppQuit()).toBe(false);

        // macOS
        mockEnv.linux = false;
        mockEnv.mac = true;
        mockDebInstall.isDeb = false;
        expect(shouldAutoInstallOnAppQuit()).toBe(true);

        // Windows
        mockEnv.linux = false;
        mockEnv.mac = false;
        expect(shouldAutoInstallOnAppQuit()).toBe(false);
    });

    it('keeps autoInstallOnAppQuit false for Linux deb and completes explicit Polkit install flow', async () => {
        mockEnv.linux = true;
        mockEnv.mac = false;
        mockDebInstall.isDeb = true;
        const onBeforeInstall = vi.fn();

        const controller = createUpdaterController({
            currentVersion: '1.0.5',
            getMainWindow: () => null,
            onBeforeInstall,
        });
        controller.startOnLaunch();
        expect(mockAutoUpdater.autoInstallOnAppQuit).toBe(false);
        expect(mockAutoUpdater.autoDownload).toBe(true);

        mockAutoUpdater.emit('update-downloaded', { version: '1.0.6' });
        expect(controller.getState().status).toBe('downloaded');

        const started = controller.installUpdate();
        expect(started).toBe(true);
        await new Promise((res) => setTimeout(res, 20));

        expect(mockDebInstall.resolvePendingDebPath).toHaveBeenCalled();
        expect(mockDebInstall.installLinuxDebViaPolkit).toHaveBeenCalledWith({
            debPath: '/home/user/.cache/ox-music-updater/pending/ox-music_1.0.6_amd64.deb',
        });
        expect(onBeforeInstall).toHaveBeenCalledTimes(1);
        expect(mockRelaunch).toHaveBeenCalledTimes(1);
        expect(mockQuit).toHaveBeenCalledTimes(1);
    });
});

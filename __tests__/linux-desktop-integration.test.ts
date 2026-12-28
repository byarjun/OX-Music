import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    buildOxDesktopEntry,
    ensureLinuxAppImageDesktopEntry,
    escapeDesktopExecPath,
} from '../src/main/features/linux/desktop-integration';

const tempDirs: string[] = [];

function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ox-desktop-test-'));
    tempDirs.push(dir);
    return dir;
}

describe('Linux AppImage desktop integration', () => {
    afterEach(() => {
        for (const dir of tempDirs.splice(0)) {
            fs.rmSync(dir, { force: true, recursive: true });
        }
    });

    it('escapes special Desktop Entry characters in Exec paths', () => {
        expect(escapeDesktopExecPath('/home/a b/OX$100%`x`"y".AppImage\nInjected=1')).toBe(
            '"/home/a b/OX\\$100%%\\`x\\`\\"y\\".AppImageInjected=1"',
        );
        const entry = buildOxDesktopEntry('/opt/apps/OX Music.AppImage');
        expect(entry).toContain('Exec="/opt/apps/OX Music.AppImage" %U');
        expect(entry).toContain('Icon=ox-music');
        expect(entry).toContain('StartupWMClass=ox-music');
    });

    it('skips non-Linux, unpackaged, missing APPIMAGE, and system deb installs', () => {
        const root = makeTempDir();
        const iconsDir = path.join(root, 'icons');
        fs.mkdirSync(iconsDir, { recursive: true });
        const appImagePath = path.join(root, 'OX-Music.AppImage');
        fs.writeFileSync(appImagePath, 'fake');
        const systemDesktop = path.join(root, 'sys-ox-music.desktop');
        fs.writeFileSync(systemDesktop, '[Desktop Entry]\n');

        expect(
            ensureLinuxAppImageDesktopEntry({
                appImagePath,
                iconsDir,
                isPackaged: true,
                platform: 'win32',
                xdgDataHome: path.join(root, 'data'),
            }).skippedReason,
        ).toBe('not-linux');

        expect(
            ensureLinuxAppImageDesktopEntry({
                appImagePath,
                iconsDir,
                isPackaged: false,
                platform: 'linux',
                xdgDataHome: path.join(root, 'data'),
            }).skippedReason,
        ).toBe('not-packaged');

        expect(
            ensureLinuxAppImageDesktopEntry({
                appImagePath: '',
                iconsDir,
                isPackaged: true,
                platform: 'linux',
                xdgDataHome: path.join(root, 'data'),
            }).skippedReason,
        ).toBe('not-appimage');

        expect(
            ensureLinuxAppImageDesktopEntry({
                appImagePath,
                iconsDir,
                isPackaged: true,
                platform: 'linux',
                systemDesktopEntryPath: systemDesktop,
                xdgDataHome: path.join(root, 'data'),
            }).skippedReason,
        ).toBe('system-installed');
    });

    it('installs hicolor icons, creates/updates desktop entry, and stays idempotent', () => {
        const root = makeTempDir();
        const iconsDir = path.join(root, 'icons');
        const dataHome = path.join(root, 'data');
        fs.mkdirSync(iconsDir, { recursive: true });
        fs.writeFileSync(path.join(iconsDir, '48x48.png'), 'png48');
        fs.writeFileSync(path.join(iconsDir, '512x512.png'), 'png512');

        const v1 = path.join(root, 'OX Music 1.0.1.AppImage');
        const v2 = path.join(root, 'OX Music 1.0.2.AppImage');
        fs.writeFileSync(v1, 'v1');
        fs.writeFileSync(v2, 'v2');

        const refreshSpy = vi.fn();
        const first = ensureLinuxAppImageDesktopEntry({
            appImagePath: v1,
            iconsDir,
            isPackaged: true,
            platform: 'linux',
            runCacheRefresh: refreshSpy,
            systemDesktopEntryPath: path.join(root, 'missing-sys.desktop'),
            xdgDataHome: dataHome,
        });
        expect(first).toEqual({ iconsUpdated: 2, wroteDesktopEntry: true });
        expect(refreshSpy).toHaveBeenCalledTimes(1);

        const desktopFile = path.join(dataHome, 'applications', 'ox-music.desktop');
        expect(fs.readFileSync(desktopFile, 'utf8')).toContain(`Exec="${v1}" %U`);
        expect(
            fs.readFileSync(
                path.join(dataHome, 'icons', 'hicolor', '512x512', 'apps', 'ox-music.png'),
                'utf8',
            ),
        ).toBe('png512');

        // Calling again with same path is a no-op
        const second = ensureLinuxAppImageDesktopEntry({
            appImagePath: v1,
            iconsDir,
            isPackaged: true,
            platform: 'linux',
            runCacheRefresh: refreshSpy,
            systemDesktopEntryPath: path.join(root, 'missing-sys.desktop'),
            xdgDataHome: dataHome,
        });
        expect(second).toEqual({ iconsUpdated: 0, wroteDesktopEntry: false });
        expect(refreshSpy).toHaveBeenCalledTimes(1);

        // Moving or updating AppImage refreshes Exec=
        const third = ensureLinuxAppImageDesktopEntry({
            appImagePath: v2,
            iconsDir,
            isPackaged: true,
            platform: 'linux',
            runCacheRefresh: refreshSpy,
            systemDesktopEntryPath: path.join(root, 'missing-sys.desktop'),
            xdgDataHome: dataHome,
        });
        expect(third).toEqual({ iconsUpdated: 0, wroteDesktopEntry: true });
        expect(fs.readFileSync(desktopFile, 'utf8')).toContain(`Exec="${v2}" %U`);
        expect(refreshSpy).toHaveBeenCalledTimes(2);
    });
});

import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    buildDebInstallArgs,
    installLinuxDebViaPolkit,
    isLinuxDebInstall,
    resolvePendingDebPath,
} from '../src/main/features/linux/deb-updater';

const tempDirs: string[] = [];

function makeFakeChild(code: null | number, stderrText = '') {
    const child = new EventEmitter() as EventEmitter & { stderr: EventEmitter };
    child.stderr = new EventEmitter();
    queueMicrotask(() => {
        if (stderrText) {
            child.stderr.emit('data', Buffer.from(stderrText));
        }
        child.emit('close', code);
    });
    return child;
}

function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ox-deb-test-'));
    tempDirs.push(dir);
    return dir;
}

describe('Linux deb updater helper', () => {
    afterEach(() => {
        for (const dir of tempDirs.splice(0)) {
            fs.rmSync(dir, { force: true, recursive: true });
        }
    });

    it('detects package-type deb accurately', () => {
        const res = makeTempDir();
        expect(isLinuxDebInstall(res)).toBe(false);
        fs.writeFileSync(path.join(res, 'package-type'), 'deb\n');
        expect(isLinuxDebInstall(res)).toBe(true);
        fs.writeFileSync(path.join(res, 'package-type'), 'AppImage\n');
        expect(isLinuxDebInstall(res)).toBe(false);
    });

    it('validates pending deb paths and rejects symlinks and outside paths', () => {
        const root = makeTempDir();
        const pending = path.join(root, 'ox-music-updater', 'pending');
        fs.mkdirSync(pending, { recursive: true });

        const validDeb = path.join(pending, 'ox-music_1.0.2_amd64.deb');
        fs.writeFileSync(validDeb, 'deb');
        const outsideDeb = path.join(root, 'evil.deb');
        fs.writeFileSync(outsideDeb, 'evil');
        const linkDeb = path.join(pending, 'link.deb');
        fs.symlinkSync(outsideDeb, linkDeb);

        expect(resolvePendingDebPath({ cacheDir: root, version: 'v1.0.2' })).toBe(validDeb);
        expect(
            resolvePendingDebPath({ cacheDir: root, helperFile: outsideDeb, version: '1.0.2' }),
        ).toBe(validDeb);
        expect(
            resolvePendingDebPath({ cacheDir: root, helperFile: linkDeb, version: '9.9.9' }),
        ).toBeNull();
    });

    it('passes debPath safely as positional arg and handles success, cancel, and 127 fallback', async () => {
        const root = makeTempDir();
        const trickyDeb = path.join(root, 'ox music $1.0.2.deb');
        fs.writeFileSync(trickyDeb, 'deb');

        const args = buildDebInstallArgs(trickyDeb);
        expect(args.slice(-2)).toEqual(['_', trickyDeb]);
        expect(args).toContain('pkexec');

        const okSpawn = vi.fn(() => makeFakeChild(0));
        expect(
            await installLinuxDebViaPolkit({ debPath: trickyDeb, spawnFn: okSpawn as never }),
        ).toEqual({
            ok: true,
        });

        const cancelSpawn = vi.fn(() => makeFakeChild(126));
        expect(
            await installLinuxDebViaPolkit({ debPath: trickyDeb, spawnFn: cancelSpawn as never }),
        ).toEqual({ cancelled: true, ok: false });

        const failSpawn = vi.fn(() => makeFakeChild(127, 'pkexec must be setuid root'));
        const failRes = await installLinuxDebViaPolkit({
            debPath: trickyDeb,
            spawnFn: failSpawn as never,
        });
        expect(failRes.ok).toBe(false);
        expect(failRes.error).toContain(`sudo dpkg -i "${trickyDeb}"`);
    });
});

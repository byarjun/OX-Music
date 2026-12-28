import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface LinuxDebInstallResult {
    cancelled?: boolean;
    error?: string;
    ok: boolean;
}

export interface LinuxDebSpawnOptions {
    debPath: string;
    spawnFn?: typeof spawn;
}

const DEB_INSTALL_SCRIPT = 'dpkg -i "$1" || { apt-get install -f -y && dpkg -i "$1"; }';

export function buildDebInstallArgs(debPath: string): string[] {
    return [
        '--user',
        '--quiet',
        '--collect',
        '--wait',
        'pkexec',
        '/bin/bash',
        '-c',
        DEB_INSTALL_SCRIPT,
        '_',
        debPath,
    ];
}

export function installLinuxDebViaPolkit(
    options: LinuxDebSpawnOptions,
): Promise<LinuxDebInstallResult> {
    const { debPath, spawnFn = spawn } = options;
    if (!isSafeDebFile(debPath)) {
        return Promise.resolve({
            error: 'Downloaded update package could not be verified.',
            ok: false,
        });
    }

    const args = buildDebInstallArgs(debPath);
    return new Promise((resolve) => {
        let stderr = '';
        let settled = false;
        const finish = (result: LinuxDebInstallResult) => {
            if (!settled) {
                settled = true;
                resolve(result);
            }
        };

        try {
            const child = spawnFn('systemd-run', args, {
                stdio: ['ignore', 'ignore', 'pipe'],
            });
            child.stderr?.on('data', (chunk: Buffer | string) => {
                if (stderr.length < 2048) {
                    stderr += String(chunk);
                }
            });
            child.on('error', () => {
                finish({
                    error: `Automatic install unavailable. Run: sudo dpkg -i "${debPath}"`,
                    ok: false,
                });
            });
            child.on('close', (code) => {
                if (code === 0) {
                    finish({ ok: true });
                    return;
                }
                if (code === 126) {
                    finish({ cancelled: true, ok: false });
                    return;
                }
                const detail = stderr.trim();
                if (code === 127 || /pkexec must be setuid/i.test(detail)) {
                    finish({
                        error: `Could not elevate automatically. Run: sudo dpkg -i "${debPath}"`,
                        ok: false,
                    });
                    return;
                }
                finish({
                    error:
                        detail ||
                        `Package install failed (exit code ${String(code ?? 'unknown')}).`,
                    ok: false,
                });
            });
        } catch {
            finish({
                error: `Automatic install unavailable. Run: sudo dpkg -i "${debPath}"`,
                ok: false,
            });
        }
    });
}

export function isLinuxDebInstall(resourcesPath = process.resourcesPath): boolean {
    if (!resourcesPath) {
        return false;
    }
    try {
        const packageTypePath = path.join(resourcesPath, 'package-type');
        return fs.readFileSync(packageTypePath, 'utf8').trim() === 'deb';
    } catch {
        return false;
    }
}

export function resolvePendingDebPath(options: {
    cacheDir: string;
    helperFile?: null | string;
    version: string;
}): null | string {
    const pendingDir = path.join(options.cacheDir, 'ox-music-updater', 'pending');
    const candidates: string[] = [];
    if (options.helperFile && path.isAbsolute(options.helperFile)) {
        candidates.push(options.helperFile);
    }
    const cleanVersion = options.version.trim().replace(/^v/, '');
    if (cleanVersion && /^[0-9A-Za-z._-]+$/.test(cleanVersion)) {
        candidates.push(path.join(pendingDir, `ox-music_${cleanVersion}_amd64.deb`));
    }

    let resolvedPending: null | string = null;
    try {
        resolvedPending = fs.realpathSync(pendingDir);
    } catch {
        resolvedPending = null;
    }

    for (const candidate of candidates) {
        if (!isSafeDebFile(candidate)) {
            continue;
        }
        if (resolvedPending) {
            try {
                const realCandidate = fs.realpathSync(candidate);
                const prefix = resolvedPending.endsWith(path.sep)
                    ? resolvedPending
                    : `${resolvedPending}${path.sep}`;
                if (!realCandidate.startsWith(prefix)) {
                    continue;
                }
                return realCandidate;
            } catch {
                continue;
            }
        }
    }

    return null;
}

function isSafeDebFile(targetPath: string): boolean {
    if (!targetPath || !path.isAbsolute(targetPath) || !targetPath.endsWith('.deb')) {
        return false;
    }
    if (targetPath.includes('\0') || targetPath.includes('\n') || targetPath.includes('\r')) {
        return false;
    }
    try {
        const stat = fs.lstatSync(targetPath);
        return stat.isFile() && !stat.isSymbolicLink();
    } catch {
        return false;
    }
}

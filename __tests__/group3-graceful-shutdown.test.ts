import { readFileSync } from 'node:fs';
import http from 'node:http';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { startBackendServer, stopBackendServer } from '../src/main/backend/server';
import { createShutdownCoordinator, runWithTimeout } from '../src/main/shutdown';

describe('Group 3 graceful shutdown coordinator and bounded cleanup', () => {
    afterEach(async () => {
        vi.useRealTimers();
        await stopBackendServer(200);
    });

    it('runs all shutdown tasks once, tolerates errors, and waits for slow tasks before completing', async () => {
        let resolveSlow!: () => void;
        const slowRun = vi.fn(
            () =>
                new Promise<void>((res) => {
                    resolveSlow = res;
                }),
        );
        const failRun = vi.fn(async () => {
            throw new Error('boom');
        });

        const coordinator = createShutdownCoordinator([
            { name: 'slow', run: slowRun, timeoutMs: 2_000 },
            { name: 'fail', run: failRun, timeoutMs: 2_000 },
        ]);

        const first = coordinator.run();
        const second = coordinator.run();
        expect(first).toBe(second);
        expect(coordinator.isShuttingDown()).toBe(true);
        expect(coordinator.isShutdownComplete()).toBe(false);

        await Promise.resolve();
        expect(slowRun).toHaveBeenCalledTimes(1);
        expect(failRun).toHaveBeenCalledTimes(1);

        resolveSlow();
        await first;

        expect(coordinator.isShuttingDown()).toBe(false);
        expect(coordinator.isShutdownComplete()).toBe(true);

        // Repeated calls after completion do not re-run tasks
        await coordinator.run();
        expect(slowRun).toHaveBeenCalledTimes(1);
        expect(failRun).toHaveBeenCalledTimes(1);
    });

    it('bounds wedged tasks (e.g. hung MPV stop()) instead of stalling quit forever', async () => {
        vi.useFakeTimers();
        const hung = vi.fn(() => new Promise<void>(() => {}));
        const promise = runWithTimeout(hung, 750);

        await vi.advanceTimersByTimeAsync(750);
        await expect(promise).resolves.toBe(false);
        expect(hung).toHaveBeenCalledTimes(1);
    });

    it('stopBackendServer closes open streaming HTTP connections without hanging', async () => {
        const server = await startBackendServer(0);
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        expect(port).toBeGreaterThan(0);

        // Open a keep-alive request socket simulating a paused audio stream
        const req = http.request({
            headers: { Connection: 'keep-alive' },
            host: '127.0.0.1',
            method: 'GET',
            path: '/api/health',
            port,
        });
        req.on('error', () => {
            // Expected when closeAllConnections tears down the socket
        });
        req.end();
        await new Promise((res) => setTimeout(res, 50));

        const startedAt = Date.now();
        await stopBackendServer(1_000);
        expect(Date.now() - startedAt).toBeLessThan(800);
    });

    it('routes MPRIS quit and window-quit through requestAppQuit instead of process.exit/app.exit', () => {
        const mprisSource = readFileSync(
            resolve(process.cwd(), 'src/main/features/linux/mpris.ts'),
            'utf8',
        );
        const mainIndexSource = readFileSync(resolve(process.cwd(), 'src/main/index.ts'), 'utf8');
        const playerSource = readFileSync(
            resolve(process.cwd(), 'src/main/features/core/player/index.ts'),
            'utf8',
        );

        expect(mprisSource).not.toContain('process.exit()');
        expect(mprisSource).toContain('requestAppQuit()');
        expect(mainIndexSource).toContain('shutdownCoordinator');
        expect(mainIndexSource).not.toMatch(/ipcMain\.on\('window-quit'[\s\S]{0,200}app\.exit\(\)/);
        expect(mainIndexSource).not.toMatch(
            /if \(forceQuit && !isInstallingUpdate\) \{\s*log\.info\('App quitting', \{ reason: 'forceQuit' \}\);\s*app\.exit\(\);/,
        );
        expect(playerSource).not.toContain("app.on('before-quit'");
        expect(playerSource).toContain('runWithTimeout(() => instance.stop()');
    });
});

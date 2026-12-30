import type { Server } from 'http';

import dns from 'node:dns';
import net from 'node:net';

import { app } from './app';
import { config } from './config/env';

// Match main process networking defaults when running the backend standalone.
dns.setDefaultResultOrder('ipv4first');
net.setDefaultAutoSelectFamilyAttemptTimeout(3000);

let serverInstance: null | Server = null;

export const startBackendServer = (port = config.port): Promise<Server> => {
    return new Promise((resolve, reject) => {
        if (serverInstance) {
            resolve(serverInstance);
            return;
        }

        const host = process.env.OX_HOST || '127.0.0.1';
        const server = app.listen(port, host, () => {
            console.log(`[OxBackend] Server running on http://${host}:${port}/api`);
            serverInstance = server;
            resolve(server);
        });
        // Prevent Node's default requestTimeout from killing paused audio stream sockets.
        // Non-stream routes are bounded by createNonStreamTimeoutMiddleware in app.ts.
        server.requestTimeout = 0;
        server.headersTimeout = 30_000;

        server.on('error', (err: any) => {
            if (err.code === 'EADDRINUSE') {
                console.warn(`[OxBackend] Port ${port} in use, existing server assumed active.`);
                resolve(server);
            } else {
                console.error('[OxBackend] Server error:', err);
                reject(err);
            }
        });
    });
};

export const stopBackendServer = (): Promise<void> => {
    return new Promise((resolve) => {
        if (!serverInstance) {
            resolve();
            return;
        }

        serverInstance.close(() => {
            console.log('[OxBackend] Server stopped.');
            serverInstance = null;
            resolve();
        });
    });
};

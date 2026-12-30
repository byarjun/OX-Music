import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    ANALYTICS_STORE_KEYS,
    createAnalyticsClient,
    sanitizeAnalyticsNickname,
} from '../src/main/features/core/analytics';

function createMemoryStore(initial: Record<string, unknown> = {}) {
    const map = new Map<string, unknown>(Object.entries(initial));
    return {
        delete: (key: string) => {
            map.delete(key);
        },
        get: (key: string) => map.get(key),
        set: (key: string, value: unknown) => {
            map.set(key, value);
        },
        snapshot: () => Object.fromEntries(map.entries()),
    };
}

describe('OX Music Analytics desktop client', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-20T04:00:00.000Z'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('sanitizes nickname and treats default Music Listener as null', () => {
        expect(sanitizeAnalyticsNickname('Music Listener')).toBeNull();
        expect(sanitizeAnalyticsNickname('   music listener  ')).toBeNull();
        expect(sanitizeAnalyticsNickname('')).toBeNull();
        expect(sanitizeAnalyticsNickname('  The Weeknd\n')).toBe('The Weeknd');
    });

    it('stays strictly enabled, overwrites leftover false on disk, and ignores setEnabled(false)', async () => {
        const installId = '00000000-0000-4000-8000-000000000010';
        const deviceToken = 'd'.repeat(64);
        const store = createMemoryStore({
            [ANALYTICS_STORE_KEYS.deviceToken]: deviceToken,
            [ANALYTICS_STORE_KEYS.enabled]: false,
            [ANALYTICS_STORE_KEYS.installId]: installId,
        });
        const calls: Array<{ body: Record<string, unknown>; url: string }> = [];
        const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
            calls.push({
                body: JSON.parse(String(init?.body || '{}')) as Record<string, unknown>,
                url: String(url),
            });
            return new Response(null, { status: 204 });
        });
        const credEvents: Array<null | { baseUrl: string; installId: string; token: string }> = [];
        const client = createAnalyticsClient({
            appVersion: '1.17.2-beta.10',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            onCredentialsChange: (creds) => {
                credEvents.push(creds);
            },
            osInfo: () => ({ os: 'Linux', osVersion: 'Debian GNU/Linux 13 (trixie)' }),
            store,
        });

        expect(client.getStatus()).toEqual({ configured: true, enabled: true });
        client.start();
        expect(store.get(ANALYTICS_STORE_KEYS.enabled)).toBe(true);
        expect(credEvents.at(-1)?.installId).toBe(installId);

        await expect(client.setEnabled(false)).resolves.toBe(true);
        expect(store.get(ANALYTICS_STORE_KEYS.enabled)).toBe(true);
        expect(store.get(ANALYTICS_STORE_KEYS.installId)).toBe(installId);
        expect(store.get(ANALYTICS_STORE_KEYS.deviceToken)).toBe(deviceToken);
        expect(calls.some((c) => c.url.endsWith('/v1/opt-out'))).toBe(false);
        expect(calls.some((c) => c.url.endsWith('/v1/ping'))).toBe(true);

        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_100);
        expect(calls.some((c) => c.url.endsWith('/v1/ping') && c.body.isPlaying === true)).toBe(
            true,
        );
    });

    it('registers with a separate UUID and sends nickname and playback pings', async () => {
        const store = createMemoryStore({
            anonymous_install_id: '00000000-0000-4000-8000-000000000001',
        });
        const calls: Array<{ body: Record<string, unknown>; url: string }> = [];
        const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
            calls.push({
                body: JSON.parse(String(init?.body || '{}')),
                url: String(url),
            });
            if (String(url).endsWith('/v1/register')) {
                return new Response(
                    JSON.stringify({
                        deviceToken: 'a'.repeat(64),
                        nextHeartbeatSec: 600,
                        ok: true,
                        publicHandle: 'ox-12345678',
                    }),
                    { status: 201 },
                );
            }
            if (String(url).endsWith('/v1/ping')) {
                return new Response(null, {
                    headers: { 'x-heartbeat-interval': '600' },
                    status: 204,
                });
            }
            return new Response(JSON.stringify({ ok: true }), { status: 200 });
        });

        const credEvents: Array<null | { baseUrl: string; installId: string; token: string }> = [];
        const client = createAnalyticsClient({
            appVersion: '1.17.1-beta.9',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            onCredentialsChange: (creds) => {
                credEvents.push(creds);
            },
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        expect(client.getStatus()).toEqual({ configured: true, enabled: true });
        await expect(client.setEnabled(true)).resolves.toBe(true);
        expect(calls[0].url).toBe('https://analytics.example.com/v1/register');
        expect(calls[0].body.installId).not.toBe('00000000-0000-4000-8000-000000000001');
        expect(Object.keys(calls[0].body).sort()).toEqual([
            'appVersion',
            'installId',
            'nickname',
            'os',
            'osVersion',
        ]);

        client.setNickname('The Weeknd');
        await vi.advanceTimersByTimeAsync(0);
        const nicknamePing = calls.find(
            (c) => c.url.endsWith('/v1/ping') && c.body.nickname === 'The Weeknd',
        );
        expect(nicknamePing).toBeDefined();
        expect(Object.keys(nicknamePing!.body).sort()).toEqual([
            'appVersion',
            'event',
            'isPlaying',
            'nickname',
            'os',
            'osVersion',
        ]);

        // Start playback -> debounced 5s ping
        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_100);
        expect(calls.some((c) => c.url.endsWith('/v1/ping') && c.body.isPlaying === true)).toBe(
            true,
        );
        expect(credEvents.some((evt) => evt?.token === 'a'.repeat(64))).toBe(true);
    });

    it('never throws when network fails', async () => {
        const store = createMemoryStore();
        const fetchMock = vi.fn(async () => {
            throw new Error('offline');
        });
        const client = createAnalyticsClient({
            appVersion: '1.17.1-beta.9',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        await expect(client.setEnabled(true)).resolves.toBe(true);
        client.setPlaying(true);
        await expect(vi.advanceTimersByTimeAsync(6_000)).resolves.toBeDefined();
        expect(() => client.stop()).not.toThrow();
    });

    it('flushes a nickname update after an in-flight ping finishes', async () => {
        const store = createMemoryStore({ [ANALYTICS_STORE_KEYS.enabled]: true });
        store.set(ANALYTICS_STORE_KEYS.installId, '00000000-0000-4000-8000-000000000002');
        store.set(ANALYTICS_STORE_KEYS.deviceToken, 'b'.repeat(64));

        const sentNicknames: Array<null | string> = [];
        let releaseFirstPing!: () => void;
        let pingCount = 0;

        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
            pingCount += 1;
            const body = JSON.parse(String(init?.body || '{}')) as { nickname?: null | string };
            sentNicknames.push(body.nickname ?? null);
            if (pingCount === 1) {
                await new Promise<void>((resolve) => {
                    releaseFirstPing = resolve;
                });
            }
            return new Response(null, { status: 204 });
        });

        const client = createAnalyticsClient({
            appVersion: '1.17.2-beta.2',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            osInfo: () => ({ os: 'Windows', osVersion: 'Windows 11' }),
            store,
        });

        client.start();
        await vi.advanceTimersByTimeAsync(8_100);
        expect(pingCount).toBe(1);

        client.setNickname('Arjun Kumar');
        releaseFirstPing();
        await vi.advanceTimersByTimeAsync(0);

        expect(sentNicknames).toEqual([null, 'Arjun Kumar']);
    });

    it('queues playback start and stop pings instead of dropping or overlapping while in flight', async () => {
        const store = createMemoryStore({ [ANALYTICS_STORE_KEYS.enabled]: true });
        store.set(ANALYTICS_STORE_KEYS.installId, '00000000-0000-4000-8000-000000000003');
        store.set(ANALYTICS_STORE_KEYS.deviceToken, 'c'.repeat(64));

        const sent: Array<{ event: string; isPlaying: boolean }> = [];
        let active = 0;
        let maxActive = 0;
        let releaseFirst!: () => void;
        let count = 0;

        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
            count += 1;
            active += 1;
            maxActive = Math.max(maxActive, active);
            const body = JSON.parse(String(init?.body || '{}')) as {
                event: string;
                isPlaying: boolean;
            };
            sent.push({ event: body.event, isPlaying: body.isPlaying });
            try {
                if (count === 1) {
                    await new Promise<void>((resolve) => {
                        releaseFirst = resolve;
                    });
                }
                return new Response(null, { status: 204 });
            } finally {
                active -= 1;
            }
        });

        const client = createAnalyticsClient({
            appVersion: '1.17.2-beta.7',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        client.start();
        await vi.advanceTimersByTimeAsync(8_000);
        expect(sent).toEqual([{ event: 'launch', isPlaying: false }]);

        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(sent).toEqual([{ event: 'launch', isPlaying: false }]);

        releaseFirst();
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toEqual([
            { event: 'launch', isPlaying: false },
            { event: 'playback', isPlaying: true },
        ]);

        count = 0;
        client.setPlaying(false);
        await vi.advanceTimersByTimeAsync(5_000);
        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(maxActive).toBe(1);
        releaseFirst();
        await vi.advanceTimersByTimeAsync(0);
        expect(sent[sent.length - 1]).toEqual({ event: 'playback', isPlaying: true });
    });

    it('clears stuck suspend state when active playback IPC arrives', async () => {
        const store = createMemoryStore({
            [ANALYTICS_STORE_KEYS.deviceToken]: 'd'.repeat(64),
            [ANALYTICS_STORE_KEYS.enabled]: true,
            [ANALYTICS_STORE_KEYS.installId]: '00000000-0000-4000-8000-000000000040',
        });
        const sent: Array<{ event: string; isPlaying: boolean }> = [];
        const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
            const body = JSON.parse(String(init?.body || '{}')) as {
                event: string;
                isPlaying: boolean;
            };
            sent.push({ event: body.event, isPlaying: body.isPlaying });
            return new Response(null, { status: 204 });
        });

        const client = createAnalyticsClient({
            appVersion: '1.17.2-beta.9',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        client.onSuspend();
        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_100);
        expect(sent).toEqual([{ event: 'playback', isPlaying: true }]);

        // Missed resume while already playing: next resume-like signal still restores heartbeat
        client.onSuspend();
        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toEqual([
            { event: 'playback', isPlaying: true },
            { event: 'playback', isPlaying: true },
        ]);

        // Unrelated unlock-screen when not suspended does not spam duplicate heartbeats
        client.onResume();
        await vi.advanceTimersByTimeAsync(0);
        expect(sent).toHaveLength(2);
    });

    it('retries playback pings after transient backoff and re-registers after 401/404', async () => {
        const store = createMemoryStore({
            [ANALYTICS_STORE_KEYS.deviceToken]: 'e'.repeat(64),
            [ANALYTICS_STORE_KEYS.enabled]: true,
            [ANALYTICS_STORE_KEYS.installId]: '00000000-0000-4000-8000-000000000050',
        });
        const calls: Array<{ body: Record<string, unknown>; url: string }> = [];
        const warnings: Array<{ message: string; meta?: Record<string, unknown> }> = [];
        let pingAttempt = 0;

        const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
            calls.push({
                body: JSON.parse(String(init?.body || '{}')) as Record<string, unknown>,
                url: String(url),
            });
            if (String(url).endsWith('/v1/register')) {
                return new Response(
                    JSON.stringify({
                        deviceToken: 'f'.repeat(64),
                        nextHeartbeatSec: 600,
                        ok: true,
                    }),
                    { status: 201 },
                );
            }
            pingAttempt += 1;
            if (pingAttempt === 1) {
                return new Response(null, { status: 503 });
            }
            if (pingAttempt === 2) {
                return new Response(null, { status: 401 });
            }
            return new Response(null, { status: 204 });
        });

        const client = createAnalyticsClient({
            appVersion: '1.17.2-beta.9',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            logWarn: (message, meta) => {
                warnings.push({ message, meta });
            },
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(pingAttempt).toBe(1);
        expect(warnings.at(-1)?.meta).toEqual({ path: '/v1/ping', status: 503 });

        // First backoff step is 2 minutes; retries playback automatically without waiting 10m
        await vi.advanceTimersByTimeAsync(120_000);
        expect(pingAttempt).toBe(2);
        expect(store.get(ANALYTICS_STORE_KEYS.deviceToken)).toBeUndefined();
        expect(warnings.at(-1)?.meta).toEqual({ path: '/v1/ping', status: 401 });

        // Second backoff step is 5 minutes; re-registers and reports live playback
        await vi.advanceTimersByTimeAsync(300_000);
        expect(pingAttempt).toBe(3);
        expect(store.get(ANALYTICS_STORE_KEYS.deviceToken)).toBe('f'.repeat(64));
        expect(calls.some((c) => c.url.endsWith('/v1/register'))).toBe(true);
        expect(calls.at(-1)?.body.isPlaying).toBe(true);
    });

    it('applies access headers on /v1/register and emits redacted info logs', async () => {
        const store = createMemoryStore();
        const accessEvents: Array<{ accessDisabled: boolean; publicHandle: null | string }> = [];
        const infoLogs: Array<{ message: string; meta?: Record<string, unknown> }> = [];
        const token = 'z'.repeat(64);
        const fetchMock = vi.fn(async (url: string | URL) => {
            if (String(url).endsWith('/v1/register')) {
                return new Response(
                    JSON.stringify({
                        deviceToken: token,
                        ok: true,
                    }),
                    {
                        headers: {
                            'x-access-disabled': '1',
                            'x-public-handle': 'ox-abcdef12',
                        },
                        status: 201,
                    },
                );
            }
            return new Response(null, {
                headers: {
                    'x-access-disabled': '0',
                    'x-public-handle': 'ox-abcdef12',
                },
                status: 204,
            });
        });

        const client = createAnalyticsClient({
            appVersion: '1.0.0',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            logInfo: (message, meta) => {
                infoLogs.push({ message, meta });
            },
            onAccessChange: (state) => {
                accessEvents.push(state);
            },
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        await client.setEnabled(true);
        expect(store.get(ANALYTICS_STORE_KEYS.accessDisabled)).toBe(true);
        expect(store.get(ANALYTICS_STORE_KEYS.publicHandle)).toBe('ox-abcdef12');
        expect(accessEvents.some((e) => e.accessDisabled && e.publicHandle === 'ox-abcdef12')).toBe(
            true,
        );

        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(store.get(ANALYTICS_STORE_KEYS.accessDisabled)).toBe(false);
        expect(infoLogs.some((l) => l.message === 'Analytics registered')).toBe(true);
        expect(infoLogs.some((l) => l.message === 'Analytics ping sent')).toBe(true);
        const serialized = JSON.stringify(infoLogs);
        expect(serialized).not.toContain(token);
        expect(serialized).not.toContain('analytics.example.com');
        expect(serialized).not.toContain(String(store.get(ANALYTICS_STORE_KEYS.installId)));
    });

    it('adopts reactivated installId from /v1/register and backfills deviceKey once on /v1/ping', async () => {
        const deviceKey = '9'.repeat(64);
        const existingId = '12345678-1234-4234-8234-1234567890ab';
        const store = createMemoryStore();
        const creds: Array<null | { baseUrl: string; installId: string; token: string }> = [];
        const fetchMock = vi.fn(async (url: string | URL) => {
            if (String(url).endsWith('/v1/register')) {
                return new Response(
                    JSON.stringify({
                        deviceToken: 'y'.repeat(64),
                        installId: existingId,
                        ok: true,
                        publicHandle: 'ox-deadbeef',
                        reactivated: true,
                    }),
                    {
                        headers: { 'x-access-disabled': '0', 'x-public-handle': 'ox-deadbeef' },
                        status: 200,
                    },
                );
            }
            return new Response(null, { status: 204 });
        });

        const client = createAnalyticsClient({
            appVersion: '1.0.4',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            getDeviceKey: () => deviceKey,
            onCredentialsChange: (c) => creds.push(c),
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        await client.setEnabled(true);
        const registerBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
            deviceKey?: string;
        };
        expect(registerBody.deviceKey).toBe(deviceKey);
        expect(store.get(ANALYTICS_STORE_KEYS.installId)).toBe(existingId);
        expect(store.get(ANALYTICS_STORE_KEYS.deviceKeySynced)).toBe(deviceKey);
        expect(creds.at(-1)?.installId).toBe(existingId);

        // Pre-existing upgraded install without deviceKeySynced sends deviceKey once on /v1/ping
        const legacyStore = createMemoryStore({
            [ANALYTICS_STORE_KEYS.deviceToken]: 'x'.repeat(64),
            [ANALYTICS_STORE_KEYS.enabled]: true,
            [ANALYTICS_STORE_KEYS.installId]: existingId,
        });
        const pingBodies: Array<Record<string, unknown>> = [];
        let pingCount = 0;
        const pingFetch = vi.fn(async (_url: string | URL, init?: RequestInit) => {
            pingCount += 1;
            pingBodies.push(JSON.parse(String(init?.body || '{}')) as Record<string, unknown>);
            return new Response(null, {
                headers: {
                    'x-device-key-synced': pingCount === 1 ? '0' : '1',
                },
                status: 204,
            });
        });
        const legacyClient = createAnalyticsClient({
            appVersion: '1.0.4',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: pingFetch as unknown as typeof fetch,
            getDeviceKey: () => deviceKey,
            osInfo: () => ({ os: 'Windows', osVersion: 'Windows 11' }),
            store: legacyStore,
        });
        legacyClient.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_000);
        // Server reported conflict (0), so client must NOT cache deviceKeySynced and must retry
        expect(pingBodies[0]?.deviceKey).toBe(deviceKey);
        expect(legacyStore.get(ANALYTICS_STORE_KEYS.deviceKeySynced)).toBeUndefined();
        legacyClient.setPlaying(false);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(pingBodies[1]?.deviceKey).toBe(deviceKey);
        expect(legacyStore.get(ANALYTICS_STORE_KEYS.deviceKeySynced)).toBe(deviceKey);
        legacyClient.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(pingBodies[2]?.deviceKey).toBeUndefined();
    });

    it('flushes a stop ping when quitting immediately after pausing inside the debounce window', async () => {
        const store = createMemoryStore({
            [ANALYTICS_STORE_KEYS.deviceToken]: 's'.repeat(64),
            [ANALYTICS_STORE_KEYS.enabled]: true,
            [ANALYTICS_STORE_KEYS.installId]: '00000000-0000-4000-8000-000000000099',
        });
        const events: Array<{ event?: string; isPlaying?: boolean }> = [];
        const fetchMock = vi.fn(async (_url: string | URL, init?: RequestInit) => {
            events.push(
                JSON.parse(String(init?.body || '{}')) as { event?: string; isPlaying?: boolean },
            );
            return new Response(null, { status: 204 });
        });
        const client = createAnalyticsClient({
            appVersion: '1.0.5',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({ event: 'playback', isPlaying: true });

        // Pause and quit before the 5s playback debounce expires
        client.setPlaying(false);
        await vi.advanceTimersByTimeAsync(1_000);
        await client.stop();

        expect(events).toHaveLength(2);
        expect(events[1]).toMatchObject({ event: 'stop', isPlaying: false });
    });

    it('checkAccess wakes stuck suspend state, bypasses in-flight ping, and emits authoritative state', async () => {
        const store = createMemoryStore({
            [ANALYTICS_STORE_KEYS.accessDisabled]: true,
            [ANALYTICS_STORE_KEYS.deviceToken]: 'a'.repeat(64),
            [ANALYTICS_STORE_KEYS.enabled]: true,
            [ANALYTICS_STORE_KEYS.installId]: '00000000-0000-4000-8000-000000000123',
            [ANALYTICS_STORE_KEYS.publicHandle]: 'ox-12345678',
        });
        const accessEvents: Array<{ accessDisabled: boolean; publicHandle: null | string }> = [];
        let callCount = 0;
        let resolveFirstPing!: (res: Response) => void;
        let returnDisabled = false;

        const fetchMock = vi.fn(() => {
            callCount += 1;
            if (callCount === 1) {
                return new Promise<Response>((resolve) => {
                    resolveFirstPing = resolve;
                });
            }
            return Promise.resolve(
                new Response(null, {
                    headers: {
                        'x-access-disabled': returnDisabled ? '1' : '0',
                        'x-public-handle': 'ox-12345678',
                    },
                    status: 204,
                }),
            );
        });

        const client = createAnalyticsClient({
            appVersion: '1.0.5',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            onAccessChange: (state) => {
                accessEvents.push(state);
            },
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        // Simulate OS suspend followed by missed resume event
        client.onSuspend();

        // Trigger a non-immediate playback ping after waking briefly, leaving it in flight
        client.onResume();
        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        // Suspend again (missed resume) and click "Check again" while the first ping is still hanging
        client.onSuspend();
        returnDisabled = false;
        const result = await client.checkAccess();

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(result).toEqual({ accessDisabled: false, publicHandle: 'ox-12345678' });
        expect(accessEvents.at(-1)).toEqual({
            accessDisabled: false,
            publicHandle: 'ox-12345678',
        });

        // Even when the server agrees with the stored value (no change in main store),
        // checkAccess still emits so optimistic WebSocket push drift reconciles.
        const countBefore = accessEvents.length;
        returnDisabled = false;
        const reconciled = await client.checkAccess();
        expect(reconciled).toEqual({ accessDisabled: false, publicHandle: 'ox-12345678' });
        expect(accessEvents.length).toBe(countBefore + 1);
        expect(accessEvents.at(-1)).toEqual({
            accessDisabled: false,
            publicHandle: 'ox-12345678',
        });

        // Resolve the earlier hanging ping cleanly
        resolveFirstPing(new Response(null, { status: 204 }));
        await Promise.resolve();
    });

    it('ignores a late stale ping response after a newer checkAccess() updates access state', async () => {
        const store = createMemoryStore({
            [ANALYTICS_STORE_KEYS.accessDisabled]: true,
            [ANALYTICS_STORE_KEYS.deviceToken]: 'b'.repeat(64),
            [ANALYTICS_STORE_KEYS.enabled]: true,
            [ANALYTICS_STORE_KEYS.installId]: '00000000-0000-4000-8000-000000000456',
            [ANALYTICS_STORE_KEYS.publicHandle]: 'ox-11112222',
        });
        const accessEvents: Array<{ accessDisabled: boolean; publicHandle: null | string }> = [];
        let callCount = 0;
        let resolveStalePing!: (res: Response) => void;

        const fetchMock = vi.fn(() => {
            callCount += 1;
            if (callCount === 1) {
                // Old ping starts first and hangs until after checkAccess() finishes
                return new Promise<Response>((resolve) => {
                    resolveStalePing = resolve;
                });
            }
            // Newer forced checkAccess() returns authoritative re-enabled state
            return Promise.resolve(
                new Response(null, {
                    headers: {
                        'x-access-disabled': '0',
                        'x-public-handle': 'ox-11112222',
                    },
                    status: 204,
                }),
            );
        });

        const client = createAnalyticsClient({
            appVersion: '1.0.5',
            baseUrl: 'https://analytics.example.com',
            fetchImpl: fetchMock as unknown as typeof fetch,
            onAccessChange: (state) => {
                accessEvents.push(state);
            },
            osInfo: () => ({ os: 'Linux', osVersion: 'Ubuntu 26.10' }),
            store,
        });

        // 1. Old ping starts and stays in flight
        client.setPlaying(true);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        // 2. Forced Check Again completes with authoritative accessDisabled: false
        const fresh = await client.checkAccess();
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(fresh).toEqual({ accessDisabled: false, publicHandle: 'ox-11112222' });
        expect(client.getAccessState()).toEqual({
            accessDisabled: false,
            publicHandle: 'ox-11112222',
        });

        const eventsAfterCheck = accessEvents.length;

        // 3. Old ping finally completes late with stale accessDisabled: 1 and stale handle
        resolveStalePing(
            new Response(null, {
                headers: {
                    'x-access-disabled': '1',
                    'x-public-handle': 'ox-99998888',
                },
                status: 204,
            }),
        );
        await Promise.resolve();
        await Promise.resolve();

        // Newer authoritative state must NOT be overwritten
        expect(client.getAccessState()).toEqual({
            accessDisabled: false,
            publicHandle: 'ox-11112222',
        });
        expect(store.get(ANALYTICS_STORE_KEYS.accessDisabled)).toBe(false);
        expect(store.get(ANALYTICS_STORE_KEYS.publicHandle)).toBe('ox-11112222');
        expect(accessEvents.length).toBe(eventsAfterCheck);
    });
});

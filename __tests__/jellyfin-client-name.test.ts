import { describe, expect, it, vi } from 'vitest';

vi.mock('axios', () => ({
    default: {
        create: vi.fn(() => ({
            defaults: {},
            interceptors: { response: { use: vi.fn() } },
            request: vi.fn(),
        })),
        isAxiosError: vi.fn(() => false),
    },
    isAxiosError: vi.fn(() => false),
}));

vi.mock('/@/i18n/i18n', () => ({
    default: {
        t: (key: string) => key,
    },
}));

vi.mock('/@/shared/api/utils', () => ({
    getClientType: () => 'desktop',
}));

vi.mock('/@/renderer/api/response-validation', () => ({
    validateResponse: (_schema: unknown, data: unknown) => data,
}));

vi.mock('/@/renderer/api/utils', () => ({
    authenticationFailure: vi.fn(),
}));

vi.mock('/@/renderer/store', () => ({
    useAuthStore: {
        getState: () => ({
            currentServer: null,
            deviceId: 'device-test-123',
        }),
    },
}));

vi.mock('/@/renderer/utils/normalize-server-url', () => ({
    getServerUrl: (server?: null | { url?: string }) => server?.url?.replace(/\/$/, ''),
}));

vi.mock('/@/shared/api/jellyfin/jellyfin-types', async () =>
    vi.importActual('../src/shared/api/jellyfin/jellyfin-types'),
);

vi.mock('/@/shared/api/navidrome/navidrome-types', async () =>
    vi.importActual('../src/shared/api/navidrome/navidrome-types'),
);

vi.mock('/@/shared/types/domain-types', async () =>
    vi.importActual('../src/shared/types/domain-types'),
);

vi.mock('/@/shared/types/features-types', async () =>
    vi.importActual('../src/shared/types/features-types'),
);

vi.mock('/@/shared/utils/is-electron', () => ({
    default: () => false,
}));

import { createAuthHeader, JELLYFIN_CLIENT_NAME } from '../src/renderer/api/jellyfin/jellyfin-api';

describe('Jellyfin client identity', () => {
    it('exports OX Music and sends Client="OX Music" while preserving DeviceId', () => {
        expect(JELLYFIN_CLIENT_NAME).toBe('OX Music');
        const header = createAuthHeader();

        expect(header).toContain('MediaBrowser Client="OX Music"');
        expect(header).toContain('DeviceId="device-test-123"');
        expect(header).toContain('Version="');
    });
});

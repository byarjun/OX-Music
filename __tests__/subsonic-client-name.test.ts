import type { AxiosRequestConfig } from 'axios';

import qs from 'qs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequest = vi.hoisted(() => vi.fn());

vi.mock('axios', () => {
    const mockAxios = {
        create: vi.fn(() => ({
            defaults: {},
            interceptors: {
                response: {
                    use: vi.fn(),
                },
            },
            request: mockRequest,
        })),
        isAxiosError: vi.fn(() => false),
    };
    return {
        default: mockAxios,
        isAxiosError: mockAxios.isAxiosError,
    };
});

vi.mock('/@/i18n/i18n', () => ({
    default: {
        t: (key: string) => key,
    },
}));

vi.mock('/@/renderer/api/utils', () => ({
    authenticationFailure: vi.fn(),
}));

vi.mock('/@/renderer/store', () => ({
    useAuthStore: {
        getState: () => ({
            currentServer: null,
        }),
    },
}));

vi.mock('/@/shared/components/toast/toast', () => ({
    toast: {
        error: vi.fn(),
    },
}));

vi.mock('/@/renderer/api/response-validation', () => ({
    validateResponse: (_schema: unknown, data: Record<string, unknown>) =>
        data?.['subsonic-response'] ?? data,
}));

vi.mock('/@/renderer/utils/normalize-server-url', () => ({
    getServerUrl: (server?: null | { url?: string }) => server?.url?.replace(/\/$/, ''),
}));

vi.mock('/@/shared/api/subsonic/subsonic-types', async () =>
    vi.importActual('../src/shared/api/subsonic/subsonic-types'),
);

vi.mock('/@/shared/api/subsonic/subsonic-normalize', () => ({
    ssNormalize: {},
}));

vi.mock('/@/shared/api/utils', () => ({
    hasFeature: (server: null | undefined | { features?: Record<string, unknown> }, key: string) =>
        Boolean(server?.features?.[key]),
    hasFeatureWithVersion: () => false,
    sortAlbumArtistList: (x: unknown) => x,
    sortAlbumList: (x: unknown) => x,
    sortSongList: (x: unknown) => x,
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

vi.mock('/@/renderer/api/subsonic/subsonic-api', async () =>
    vi.importActual('../src/renderer/api/subsonic/subsonic-api'),
);

vi.mock('/@/renderer/api/subsonic/subsonic-structured-lyrics', () => ({
    mapStructuredLyric: vi.fn(),
}));

vi.mock('/@/renderer/utils', () => ({
    randomString: () => 'fixed-salt12',
}));

vi.mock('/@/renderer/features/player/components/audio-players', () => ({
    getDefaultTranscodingProfiles: () => [],
    getDirectPlayProfiles: () => [],
}));

vi.mock('/@/renderer/utils/logger', () => ({
    logger: {
        error: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
    },
}));

import { ssApiClient, SUBSONIC_CLIENT_NAME } from '../src/renderer/api/subsonic/subsonic-api';
import { SubsonicController } from '../src/renderer/api/subsonic/subsonic-controller';
import { ServerListItemWithCredential, ServerType } from '../src/shared/types/domain-types';
import { ServerFeature } from '../src/shared/types/features-types';

const makeServer = (
    features: ServerListItemWithCredential['features'] = {},
): ServerListItemWithCredential =>
    ({
        credential: 'u=demo&s=salt&t=token',
        features,
        id: 'subsonic-1',
        name: 'Test Navidrome',
        type: ServerType.SUBSONIC,
        url: 'https://music.example.test',
        userId: 'u1',
        username: 'demo',
    }) as ServerListItemWithCredential;

describe('Subsonic client identifier', () => {
    beforeEach(() => {
        mockRequest.mockReset();
        mockRequest.mockResolvedValue({
            data: {
                'subsonic-response': {
                    status: 'ok',
                    user: { adminRole: false, username: 'demo' },
                    version: '1.16.1',
                },
            },
            headers: {},
            status: 200,
        });
    });

    it('exports OX Music as the single shared client identifier', () => {
        expect(SUBSONIC_CLIENT_NAME).toBe('OX Music');
    });

    it('sends c=OX Music on GET, OS_FORM_POST, and getTranscodeDecision POST requests', async () => {
        await ssApiClient({ server: makeServer() }).getGenres({ query: {} });
        const getReq = mockRequest.mock.calls[0][0] as AxiosRequestConfig;
        expect(getReq.method).toBe('GET');
        expect(getReq.params.c).toBe('OX Music');

        await ssApiClient({
            server: makeServer({ [ServerFeature.OS_FORM_POST]: [1] }),
        }).getGenres({ query: {} });
        const postReq = mockRequest.mock.calls[1][0] as AxiosRequestConfig;
        expect(postReq.method).toBe('POST');
        expect(qs.parse(String(postReq.data)).c).toBe('OX Music');

        mockRequest.mockResolvedValueOnce({
            data: {
                'subsonic-response': {
                    status: 'ok',
                    transcodeDecision: { canDirectPlay: true },
                    version: '1.16.1',
                },
            },
            headers: {},
            status: 200,
        });
        await ssApiClient({ server: makeServer() }).getTranscodeDecision({
            body: {
                codecProfiles: [],
                directPlayProfiles: [],
                maxAudioBitrate: 0,
                maxTranscodingAudioBitrate: 0,
                name: SUBSONIC_CLIENT_NAME,
                platform: 'test',
                transcodingProfiles: [],
            },
            query: { mediaId: 'song-1', mediaType: 'song' },
        });
        const tdReq = mockRequest.mock.calls[2][0] as AxiosRequestConfig;
        expect(tdReq.method).toBe('POST');
        expect(tdReq.params.c).toBe('OX Music');
        expect(JSON.parse(String(tdReq.data)).name).toBe('OX Music');
    });

    it('uses OX Music across authenticate, cover art, download, direct stream, and transcode stream URLs', async () => {
        const server = makeServer({ [ServerFeature.OS_TRANSCODE_DECISION]: [1] });

        await SubsonicController.authenticate('https://music.example.test', {
            legacy: false,
            password: 'secret',
            username: 'demo',
        });
        const authReq = mockRequest.mock.calls[0][0] as AxiosRequestConfig;
        expect(qs.stringify(authReq.params, { arrayFormat: 'repeat' })).toContain('c=OX%20Music');

        const coverUrl = SubsonicController.getImageUrl({
            apiClientProps: { server },
            query: { id: 'cov-1', size: 300 },
        });
        expect(coverUrl).toContain('c=OX%20Music');

        const downloadUrl = SubsonicController.getDownloadUrl({
            apiClientProps: { server },
            query: { id: 'song-1' },
        });
        expect(downloadUrl).toContain('c=OX%20Music');

        const directStreamUrl = await SubsonicController.getStreamUrl({
            apiClientProps: { server },
            query: { id: 'song-1', skipAutoTranscode: true },
        });
        expect(directStreamUrl).toContain('c=OX%20Music');

        mockRequest.mockResolvedValueOnce({
            data: {
                'subsonic-response': {
                    status: 'ok',
                    transcodeDecision: {
                        canDirectPlay: false,
                        transcodeParams: 'abc123',
                        transcodeReason: ['codec'],
                    },
                    version: '1.16.1',
                },
            },
            headers: {},
            status: 200,
        });
        const transcodeStreamUrl = await SubsonicController.getStreamUrl({
            apiClientProps: { server },
            query: { id: 'song-1', mediaType: 'song' },
        });
        const tdReq = mockRequest.mock.calls[1][0] as AxiosRequestConfig;
        expect(tdReq.params.c).toBe('OX Music');
        expect(JSON.parse(String(tdReq.data)).name).toBe('OX Music');
        expect(transcodeStreamUrl).toContain('/rest/getTranscodeStream.view?');
        expect(transcodeStreamUrl).toContain('c=OX+Music');
    });
});

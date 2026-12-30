import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    createCustomFontProtocolHandler,
    createMotionCoverProtocolHandler,
    CUSTOM_FONT_PROTOCOL,
    CUSTOM_MEDIA_PROTOCOL,
    getCustomProtocolPrivileges,
} from '../src/main/features/core/protocols';

const SAFE_MP4_NAME = 'a1b2c3d4e5f60718293a.mp4';
const SAFE_FILENAME_RE = /^[a-f0-9]{20}\.mp4$/;

describe('Phase 5: OX custom protocols', () => {
    const tempDirs: string[] = [];

    afterEach(async () => {
        for (const dir of tempDirs.splice(0)) {
            await fs.rm(dir, { force: true, recursive: true });
        }
    });

    it('registers ox with corsEnabled only and ox-media with media privileges', () => {
        const schemes = getCustomProtocolPrivileges();
        const byScheme = new Map(schemes.map((s) => [s.scheme, s.privileges]));

        expect(byScheme.get(CUSTOM_FONT_PROTOCOL)).toEqual({ corsEnabled: true });

        const expectedMedia = {
            corsEnabled: true,
            secure: true,
            standard: true,
            stream: true,
            supportFetchAPI: true,
        };
        expect(byScheme.get(CUSTOM_MEDIA_PROTOCOL)).toEqual(expectedMedia);
        expect(schemes).toHaveLength(2);
    });

    it('serves valid custom fonts via ox:, ignoring URL path', async () => {
        const onInvalidFont = vi.fn();
        const woff2Bytes = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0x00, 0x01, 0x02]);
        const fetchFile = vi.fn(async (url: string) => {
            expect(url).toBe('file:///fonts/configured.woff2');
            return new Response(woff2Bytes, {
                headers: { 'content-type': 'application/octet-stream' },
                status: 200,
            });
        });

        const handler = createCustomFontProtocolHandler({
            fetchFile,
            getFontPath: () => '/fonts/configured.woff2',
            onInvalidFont,
        });

        const oxRes = await handler(new Request('ox:/ignored/traversal/../etc/passwd'));
        expect(oxRes.status).toBe(200);
        expect(new Uint8Array(await oxRes.arrayBuffer())).toEqual(woff2Bytes);

        expect(fetchFile).toHaveBeenCalledTimes(1);
        expect(onInvalidFont).not.toHaveBeenCalled();
    });

    it('serves font/woff2 by content-type, rejects invalid content/paths with 403, and handles missing files with 404', async () => {
        const onInvalidFont = vi.fn();

        const headerFont = createCustomFontProtocolHandler({
            fetchFile: async () =>
                new Response(new Uint8Array([1, 2, 3]), {
                    headers: { 'content-type': 'font/woff2' },
                    status: 200,
                }),
            getFontPath: () => '/fonts/a.woff2',
            onInvalidFont,
        });
        expect((await headerFont(new Request('ox:/fonts/a.woff2'))).status).toBe(200);

        const invalidMagic = createCustomFontProtocolHandler({
            fetchFile: async () =>
                new Response(new TextEncoder().encode('not-a-font'), {
                    headers: { 'content-type': 'text/plain' },
                    status: 200,
                }),
            getFontPath: () => '/etc/passwd',
            onInvalidFont,
        });
        expect((await invalidMagic(new Request('ox:/etc/passwd'))).status).toBe(403);
        expect(onInvalidFont).toHaveBeenCalledWith('/etc/passwd');

        const nonStringPath = createCustomFontProtocolHandler({
            fetchFile: vi.fn(),
            getFontPath: () => null,
            onInvalidFont,
        });
        expect((await nonStringPath(new Request('ox:/anything'))).status).toBe(403);

        const wrongScheme = createCustomFontProtocolHandler({
            fetchFile: vi.fn(),
            getFontPath: () => '/fonts/a.woff2',
            onInvalidFont,
        });
        expect((await wrongScheme(new Request('http://example.com/a.woff2'))).status).toBe(403);

        const missingFile = createCustomFontProtocolHandler({
            fetchFile: async () => {
                throw new Error('ENOENT');
            },
            getFontPath: () => '/fonts/missing.woff2',
            onInvalidFont,
        });
        expect((await missingFile(new Request('ox:/fonts/missing.woff2'))).status).toBe(404);
    });

    it('serves motion-cover MP4 full, HEAD, Range, and suffix-Range via ox-media:', async () => {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ox-proto-'));
        tempDirs.push(dir);
        const filePath = path.join(dir, SAFE_MP4_NAME);
        const payload = Buffer.from('0123456789abcdefghijklmnopqrstuvwxyz');
        await fs.writeFile(filePath, payload);

        const handler = createMotionCoverProtocolHandler({
            resolveFilePath: (filename) =>
                SAFE_FILENAME_RE.test(filename) ? path.join(dir, filename) : null,
        });

        const oxFull = await handler(new Request(`ox-media://motion-cover/${SAFE_MP4_NAME}`));
        expect(oxFull.status).toBe(200);
        expect(oxFull.headers.get('content-type')).toBe('video/mp4');
        expect(oxFull.headers.get('content-length')).toBe(String(payload.length));
        expect(Buffer.from(await oxFull.arrayBuffer()).equals(payload)).toBe(true);

        const headRes = await handler(
            new Request(`ox-media://motion-cover/${SAFE_MP4_NAME}`, { method: 'HEAD' }),
        );
        expect(headRes.status).toBe(200);
        expect(headRes.headers.get('content-length')).toBe(String(payload.length));
        expect((await headRes.arrayBuffer()).byteLength).toBe(0);

        const rangeRes = await handler(
            new Request(`ox-media://motion-cover/${SAFE_MP4_NAME}`, {
                headers: { range: 'bytes=0-9' },
            }),
        );
        expect(rangeRes.status).toBe(206);
        expect(rangeRes.headers.get('content-range')).toBe(`bytes 0-9/${payload.length}`);
        expect(Buffer.from(await rangeRes.arrayBuffer()).toString()).toBe('0123456789');

        const suffixRes = await handler(
            new Request(`ox-media://motion-cover/${SAFE_MP4_NAME}`, {
                headers: { range: 'bytes=-5' },
            }),
        );
        expect(suffixRes.status).toBe(206);
        expect(Buffer.from(await suffixRes.arrayBuffer()).toString()).toBe('vwxyz');

        const badRange = await handler(
            new Request(`ox-media://motion-cover/${SAFE_MP4_NAME}`, {
                headers: { range: 'bytes=999-1000' },
            }),
        );
        expect(badRange.status).toBe(416);
        expect(badRange.headers.get('content-range')).toBe(`bytes */${payload.length}`);
    });

    it('blocks traversal, wrong hostnames, wrong schemes, missing files, and empty files', async () => {
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ox-proto-sec-'));
        tempDirs.push(dir);
        const emptyName = '00000000000000000000.mp4';
        await fs.writeFile(path.join(dir, emptyName), Buffer.alloc(0));

        const handler = createMotionCoverProtocolHandler({
            resolveFilePath: (filename) => {
                if (!SAFE_FILENAME_RE.test(filename)) return null;
                return path.join(dir, filename);
            },
        });

        expect((await handler(new Request('ox-media://motion-cover/../etc/passwd'))).status).toBe(
            404,
        );
        expect(
            (await handler(new Request('ox-media://motion-cover/%2e%2e%2fsecret.mp4'))).status,
        ).toBe(404);
        expect((await handler(new Request(`ox-media://other-host/${SAFE_MP4_NAME}`))).status).toBe(
            404,
        );
        expect((await handler(new Request(`https://motion-cover/${SAFE_MP4_NAME}`))).status).toBe(
            404,
        );
        expect((await handler(new Request(`ox-media://motion-cover/${emptyName}`))).status).toBe(
            404,
        );
        // Non-existent valid-looking filename returns 500 if resolveFilePath skips existsSync;
        // real getMotionCoverFilePath checks existsSync and returns null -> 404.
        const missingHandler = createMotionCoverProtocolHandler({
            resolveFilePath: () => null,
        });
        expect(
            (await missingHandler(new Request(`ox-media://motion-cover/${SAFE_MP4_NAME}`))).status,
        ).toBe(404);
    });
});

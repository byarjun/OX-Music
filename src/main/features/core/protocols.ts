import { createReadStream } from 'node:fs';
import { stat as fsStat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';

export const CUSTOM_FONT_PROTOCOL = 'ox';
export const CUSTOM_MEDIA_PROTOCOL = 'ox-media';

const ALLOWED_FONT_SCHEMES = new Set([`${CUSTOM_FONT_PROTOCOL}:`]);
const ALLOWED_MEDIA_SCHEMES = new Set([`${CUSTOM_MEDIA_PROTOCOL}:`]);

const FONT_HEADERS = new Set([
    'font/collection',
    'font/otf',
    'font/sfnt',
    'font/ttf',
    'font/woff',
    'font/woff2',
]);

const FONT_FOUR_BYTE_MAGIC_NUMBERS = new Set([
    0x4f54544f, // font/otf
    0x774f4632, // font/woff2
    0x774f4646, // font/woff
]);

const FONT_FIVE_BYTE_MAGIC_NUMBERS = new Set([
    0x0001000000, // ttf, collection, sfnt
]);

export function createCustomFontProtocolHandler(deps: {
    fetchFile: (url: string) => Promise<Response>;
    getFontPath: () => unknown;
    onInvalidFont?: (filePath: unknown) => void;
}) {
    return async (request: Request): Promise<Response> => {
        try {
            const parsed = new URL(request.url);
            if (!ALLOWED_FONT_SCHEMES.has(parsed.protocol)) {
                return new Response(null, { status: 403, statusText: 'Forbidden' });
            }
        } catch {
            return new Response(null, { status: 400, statusText: 'Bad Request' });
        }

        // Ignore the URL path and serve only the explicitly configured local font file.
        const filePath = deps.getFontPath();
        if (typeof filePath !== 'string' || !filePath) {
            deps.onInvalidFont?.(filePath);
            return new Response(null, {
                status: 403,
                statusText: 'Forbidden',
            });
        }

        let response: Response;
        try {
            response = await deps.fetchFile(pathToFileURL(filePath).href);
        } catch {
            return new Response(null, { status: 404, statusText: 'Not Found' });
        }

        const contentType = response.headers.get('content-type');
        if (contentType && FONT_HEADERS.has(contentType)) {
            return response;
        }

        const payload = await response.arrayBuffer();
        const magicNumber = new Uint8Array(payload.slice(0, 5));
        const fiveHex = bytesToInt(magicNumber, 5);
        const fourHex = bytesToInt(magicNumber, 4);

        if (
            FONT_FIVE_BYTE_MAGIC_NUMBERS.has(fiveHex) ||
            FONT_FOUR_BYTE_MAGIC_NUMBERS.has(fourHex)
        ) {
            return new Response(payload, {
                headers: response.headers,
            });
        }

        deps.onInvalidFont?.(filePath);
        return new Response(null, {
            status: 403,
            statusText: 'Forbidden',
        });
    };
}

export function createMotionCoverProtocolHandler(deps: {
    resolveFilePath: (filename: string) => null | string;
}) {
    return async (request: Request): Promise<Response> => {
        try {
            const parsed = new URL(request.url);
            if (!ALLOWED_MEDIA_SCHEMES.has(parsed.protocol) || parsed.hostname !== 'motion-cover') {
                return new Response(null, { status: 404 });
            }

            const filename = parsed.pathname.replace(/^\/+/, '');
            const filePath = deps.resolveFilePath(filename);
            if (!filePath) {
                return new Response(null, { status: 404 });
            }

            const fileStat = await fsStat(filePath);
            const totalSize = fileStat.size;
            if (totalSize <= 0) {
                return new Response(null, { status: 404 });
            }

            const rangeHeader = request.headers.get('range');
            const baseHeaders: Record<string, string> = {
                'Accept-Ranges': 'bytes',
                'Cache-Control': 'public, max-age=31536000, immutable',
                'Content-Type': 'video/mp4',
            };

            if (rangeHeader) {
                const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
                if (!match || (!match[1] && !match[2])) {
                    return new Response(null, {
                        headers: { 'Content-Range': `bytes */${totalSize}` },
                        status: 416,
                    });
                }

                let start: number;
                let end: number;
                if (!match[1]) {
                    const suffixLength = Number(match[2]);
                    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
                        return new Response(null, {
                            headers: { 'Content-Range': `bytes */${totalSize}` },
                            status: 416,
                        });
                    }
                    start = Math.max(0, totalSize - suffixLength);
                    end = totalSize - 1;
                } else {
                    start = Number(match[1]);
                    end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
                }

                if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
                    return new Response(null, {
                        headers: { 'Content-Range': `bytes */${totalSize}` },
                        status: 416,
                    });
                }

                const headers = {
                    ...baseHeaders,
                    'Content-Length': String(end - start + 1),
                    'Content-Range': `bytes ${start}-${end}/${totalSize}`,
                };

                if (request.method === 'HEAD') {
                    return new Response(null, { headers, status: 206 });
                }

                const stream = Readable.toWeb(
                    createReadStream(filePath, { end, start }),
                ) as unknown as BodyInit;
                return new Response(stream, { headers, status: 206 });
            }

            const headers = {
                ...baseHeaders,
                'Content-Length': String(totalSize),
            };
            if (request.method === 'HEAD') {
                return new Response(null, { headers, status: 200 });
            }

            const stream = Readable.toWeb(createReadStream(filePath)) as unknown as BodyInit;
            return new Response(stream, { headers, status: 200 });
        } catch {
            return new Response(null, { status: 500 });
        }
    };
}

export function getCustomProtocolPrivileges() {
    return [
        { privileges: { corsEnabled: true }, scheme: CUSTOM_FONT_PROTOCOL },
        {
            privileges: {
                corsEnabled: true,
                secure: true,
                standard: true,
                stream: true,
                supportFetchAPI: true,
            },
            scheme: CUSTOM_MEDIA_PROTOCOL,
        },
    ];
}

function bytesToInt(array: Uint8Array, length: number): number {
    let value = 0;
    for (let i = 0; i < length; i++) {
        value = (value << 8) + array[i];
    }
    return value;
}

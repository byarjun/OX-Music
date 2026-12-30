import { useEffect, useState } from 'react';

export interface ArtworkCropRect {
    height: number;
    width: number;
    x: number;
    y: number;
}

const MAX_CACHE_ENTRIES = 300;
// 480 analyzes standard YouTube hqdefault.jpg (480x360) at exact 1:1 native pixel precision.
const ANALYSIS_MAX_DIM = 480;

const resolvedCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

/**
 * Detects strictly bounded YouTube thumbnail padding on non-square images:
 * - 4:3 letterbox (`hqdefault` / `sddefault`): trims ONLY the exact `(h - w * 9/16) / 2`
 *   black bars (never eats dark artwork/sky deeper inside the frame).
 * - 16:9 Art-Track pillarbox: trims symmetric flat solid-color sidebars ONLY up to
 *   the exact centered 1:1 square boundary `(w - activeH) / 2`.
 * Returns the exact detected bar boundary (before any 1px native anti-ringing inset),
 * or null for square/portrait images and any clean edge-to-edge frame.
 */
export function detectArtworkCropRect(
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
): ArtworkCropRect | null {
    if (width < 32 || height < 24 || pixels.length < width * height * 4) {
        return null;
    }

    const aspect = width / height;
    // Never touch square (1:1) or portrait images — dark borders can be real album art.
    if (aspect < 1.15) {
        return null;
    }

    // 1. Exact 4:3 -> 16:9 black letterbox check (e.g. 480x360 -> 480x270, 640x480 -> 640x360)
    let hasLetterbox = false;
    let cropTop = 0;
    let cropBottom = height;

    if (aspect >= 1.25 && aspect <= 1.42) {
        const expectedBar = Math.round((height - (width * 9) / 16) / 2);
        const checkDepth = Math.max(1, expectedBar - 2);
        if (expectedBar >= 3) {
            let allTopBlack = true;
            for (let y = 0; y < checkDepth; y += 1) {
                if (!isBlackRow(pixels, width, y)) {
                    allTopBlack = false;
                    break;
                }
            }
            let allBottomBlack = true;
            for (let y = height - checkDepth; y < height; y += 1) {
                if (!isBlackRow(pixels, width, y)) {
                    allBottomBlack = false;
                    break;
                }
            }
            if (allTopBlack && allBottomBlack) {
                hasLetterbox = true;
                cropTop = Math.min(height - 1, expectedBar);
                cropBottom = Math.max(cropTop + 1, height - expectedBar);
            }
        }
    }

    const activeHeight = cropBottom - cropTop;

    // 2. Exact symmetric flat solid-color pillarbox check up to centered 1:1 square
    let hasPillarbox = false;
    let cropLeft = 0;
    let cropRight = width;

    const expectedSide = Math.round((width - activeHeight) / 2);
    if (expectedSide >= Math.round(width * 0.14)) {
        const midY = Math.floor((cropTop + cropBottom) / 2);
        const leftEdgeIdx = (midY * width + 0) * 4;
        const rightEdgeIdx = (midY * width + (width - 1)) * 4;
        const maxScan = Math.min(Math.floor(width * 0.26), expectedSide + 2);

        let left = 0;
        while (
            left < maxScan &&
            isFlatSolidColumn(
                pixels,
                width,
                left,
                cropTop,
                cropBottom,
                pixels[leftEdgeIdx],
                pixels[leftEdgeIdx + 1],
                pixels[leftEdgeIdx + 2],
            )
        ) {
            left += 1;
        }

        let right = width;
        while (
            width - right < maxScan &&
            right > left &&
            isFlatSolidColumn(
                pixels,
                width,
                right - 1,
                cropTop,
                cropBottom,
                pixels[rightEdgeIdx],
                pixels[rightEdgeIdx + 1],
                pixels[rightEdgeIdx + 2],
            )
        ) {
            right -= 1;
        }

        const rightDist = width - right;
        const symTolerance = Math.max(3, Math.round(width * 0.02));
        if (
            left >= expectedSide * 0.85 &&
            rightDist >= expectedSide * 0.85 &&
            Math.abs(left - rightDist) <= symTolerance
        ) {
            hasPillarbox = true;
            const cappedSide = Math.min(expectedSide, left, rightDist);
            cropLeft = Math.min(width - 1, cappedSide);
            cropRight = Math.max(cropLeft + 1, width - cappedSide);
        }
    }

    if (!hasLetterbox && !hasPillarbox) {
        return null;
    }

    return {
        height: cropBottom - cropTop,
        width: cropRight - cropLeft,
        x: cropLeft,
        y: cropTop,
    };
}

export function getCachedSmartCoverUrl(url: null | string | undefined): string | undefined {
    if (!url) return undefined;
    return resolvedCache.get(url);
}

/**
 * Only YouTube video thumbnails (`ytimg.com` / `img.youtube.com`) bake 4:3
 * letterbox bars or 16:9 Art-Track pillarbox bars into the image pixels.
 * Official square album art (`googleusercontent.com`, `ggpht.com`, local tags,
 * etc.) must NEVER be cropped — dark margins can be intentional artwork (e.g.
 * Justice's Hyperdrama).
 */
export function isSmartCropCandidate(url: null | string | undefined): boolean {
    if (!url || typeof url !== 'string') return false;
    try {
        const { hostname, protocol } = new URL(url.trim());
        if (protocol !== 'https:' && protocol !== 'http:') return false;
        const host = hostname.toLowerCase();
        return host === 'ytimg.com' || host.endsWith('.ytimg.com') || host === 'img.youtube.com';
    } catch {
        return false;
    }
}

export function isYtimgCoverUrl(url: null | string | undefined): boolean {
    return isSmartCropCandidate(url);
}

export async function resolveSmartCoverUrl(url: string): Promise<string> {
    if (!url || !isSmartCropCandidate(url)) return url;

    const cached = resolvedCache.get(url);
    if (cached) {
        setCached(url, cached);
        return cached;
    }

    const existing = inFlight.get(url);
    if (existing) return existing;

    const promise = (async (): Promise<string> => {
        if (typeof document === 'undefined' || typeof Image === 'undefined') {
            return url;
        }
        try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const el = new Image();
                el.crossOrigin = 'anonymous';
                el.referrerPolicy = 'no-referrer';
                el.decoding = 'async';
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error('image-load-failed'));
                el.src = url;
            });

            const natW = img.naturalWidth;
            const natH = img.naturalHeight;
            if (natW < 32 || natH < 24 || natW / natH < 1.15) {
                setCached(url, url);
                return url;
            }

            const scale = Math.min(1, ANALYSIS_MAX_DIM / Math.max(natW, natH));
            const anaW = Math.max(32, Math.round(natW * scale));
            const anaH = Math.max(24, Math.round(natH * scale));

            const anaCanvas = document.createElement('canvas');
            anaCanvas.width = anaW;
            anaCanvas.height = anaH;
            const anaCtx = anaCanvas.getContext('2d', { willReadFrequently: true });
            if (!anaCtx) {
                setCached(url, url);
                return url;
            }

            anaCtx.drawImage(img, 0, 0, anaW, anaH);
            const data = anaCtx.getImageData(0, 0, anaW, anaH).data;
            const rect = detectArtworkCropRect(data, anaW, anaH);
            if (!rect) {
                setCached(url, url);
                return url;
            }

            // Apply a single native-pixel anti-ringing inset only on cropped axes,
            // avoiding over-cropping when analysis is downscaled.
            let srcY = 0;
            let srcH = natH;
            if (rect.y > 0) {
                const natBar = Math.round((natH - (natW * 9) / 16) / 2);
                srcY = Math.min(natH - 1, natBar + 1);
                srcH = Math.max(1, natH - 2 * srcY);
            }

            let srcX = 0;
            let srcW = natW;
            if (rect.x > 0) {
                const natExpectedSide = Math.round((natW - srcH) / 2);
                const rawSide = Math.round((rect.x / anaW) * natW);
                const snapTolerance = Math.max(3, Math.ceil(2 / scale));
                const side =
                    Math.abs(rawSide - natExpectedSide) <= snapTolerance
                        ? natExpectedSide
                        : Math.min(natExpectedSide, rawSide);
                srcX = Math.min(natW - 1, side + 1);
                srcW = Math.max(1, natW - 2 * srcX);
            }

            const outCanvas = document.createElement('canvas');
            outCanvas.width = srcW;
            outCanvas.height = srcH;
            const outCtx = outCanvas.getContext('2d');
            if (!outCtx) {
                setCached(url, url);
                return url;
            }

            outCtx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);

            const blob = await new Promise<Blob | null>((resolve) =>
                outCanvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92),
            );
            if (!blob) {
                setCached(url, url);
                return url;
            }

            const blobUrl = URL.createObjectURL(blob);
            setCached(url, blobUrl);
            return blobUrl;
        } catch {
            setCached(url, url);
            return url;
        } finally {
            inFlight.delete(url);
        }
    })();

    inFlight.set(url, promise);
    return promise;
}

/**
 * Returns a clean, bar-free artwork URL for `ytimg.com` thumbnails.
 * Official album art URLs (`googleusercontent.com`, `ggpht.com`, local covers)
 * pass straight through synchronously untouched.
 */
export function useSmartCoverUrl(url: null | string | undefined): string {
    const raw = typeof url === 'string' ? url.trim() : '';
    const [resolved, setResolved] = useState<string>(() => {
        if (!raw) return '';
        if (!isSmartCropCandidate(raw)) return raw;
        return getCachedSmartCoverUrl(raw) ?? '';
    });

    useEffect(() => {
        if (!raw) {
            setResolved('');
            return;
        }
        if (!isSmartCropCandidate(raw)) {
            setResolved(raw);
            return;
        }
        const cached = getCachedSmartCoverUrl(raw);
        if (cached) {
            setResolved(cached);
            return;
        }
        setResolved('');

        let cancelled = false;
        void resolveSmartCoverUrl(raw).then((nextUrl) => {
            if (!cancelled) {
                setResolved(nextUrl);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [raw]);

    useEffect(() => {
        if (!resolved || !resolved.startsWith('blob:')) {
            return undefined;
        }
        retainBlobUrl(resolved);
        return () => {
            releaseBlobUrl(resolved);
        };
    }, [resolved]);

    return resolved;
}

function colorDistance(
    r1: number,
    g1: number,
    b1: number,
    r2: number,
    g2: number,
    b2: number,
): number {
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return Math.sqrt(dr * dr + dg * dg + db * db);
}

function isBlackRow(
    pixels: Uint8ClampedArray,
    width: number,
    y: number,
    threshold = 16,
    ratio = 0.97,
): boolean {
    let blackCount = 0;
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += 1) {
        const idx = rowOffset + x * 4;
        if (Math.max(pixels[idx], pixels[idx + 1], pixels[idx + 2]) <= threshold) {
            blackCount += 1;
        }
    }
    return blackCount / width >= ratio;
}

function isFlatSolidColumn(
    pixels: Uint8ClampedArray,
    width: number,
    x: number,
    yStart: number,
    yEnd: number,
    edgeR: number,
    edgeG: number,
    edgeB: number,
): boolean {
    const span = yEnd - yStart;
    if (span <= 0) return false;
    const midY = Math.floor((yStart + yEnd) / 2);
    const midIdx = (midY * width + x) * 4;
    const refR = pixels[midIdx];
    const refG = pixels[midIdx + 1];
    const refB = pixels[midIdx + 2];

    if (colorDistance(refR, refG, refB, edgeR, edgeG, edgeB) > 20) {
        return false;
    }

    let matchCount = 0;
    for (let y = yStart; y < yEnd; y += 1) {
        const idx = (y * width + x) * 4;
        const dist = colorDistance(pixels[idx], pixels[idx + 1], pixels[idx + 2], refR, refG, refB);
        if (dist <= 14) {
            matchCount += 1;
        }
    }
    return matchCount / span >= 0.96;
}

const activeBlobRefCounts = new Map<string, number>();
const pendingBlobRevocations = new Set<string>();

const BLOB_REVOKE_GRACE_MS = 10_000;
const pendingRevokeTimers = new Map<string, ReturnType<typeof setTimeout>>();

function releaseBlobUrl(blobUrl: string): void {
    const current = activeBlobRefCounts.get(blobUrl) ?? 0;
    if (current <= 1) {
        activeBlobRefCounts.delete(blobUrl);
        if (pendingBlobRevocations.has(blobUrl) && typeof URL !== 'undefined') {
            scheduleBlobRevocation(blobUrl);
        }
    } else {
        activeBlobRefCounts.set(blobUrl, current - 1);
    }
}

function retainBlobUrl(blobUrl: string): void {
    const timer = pendingRevokeTimers.get(blobUrl);
    if (timer !== undefined) {
        clearTimeout(timer);
        pendingRevokeTimers.delete(blobUrl);
    }
    activeBlobRefCounts.set(blobUrl, (activeBlobRefCounts.get(blobUrl) ?? 0) + 1);
}

function scheduleBlobRevocation(blobUrl: string): void {
    if (pendingRevokeTimers.has(blobUrl)) return;
    const timer = setTimeout(() => {
        pendingRevokeTimers.delete(blobUrl);
        if (
            pendingBlobRevocations.has(blobUrl) &&
            (activeBlobRefCounts.get(blobUrl) ?? 0) === 0 &&
            typeof URL !== 'undefined'
        ) {
            pendingBlobRevocations.delete(blobUrl);
            URL.revokeObjectURL(blobUrl);
        }
    }, BLOB_REVOKE_GRACE_MS);
    pendingRevokeTimers.set(blobUrl, timer);
}

function setCached(key: string, value: string): void {
    if (resolvedCache.has(key)) {
        resolvedCache.delete(key);
    }
    resolvedCache.set(key, value);

    if (resolvedCache.size > MAX_CACHE_ENTRIES) {
        const oldestKey = resolvedCache.keys().next().value;
        if (oldestKey !== undefined) {
            const oldestVal = resolvedCache.get(oldestKey);
            resolvedCache.delete(oldestKey);
            if (oldestVal && oldestVal.startsWith('blob:') && typeof URL !== 'undefined') {
                pendingBlobRevocations.add(oldestVal);
                if ((activeBlobRefCounts.get(oldestVal) ?? 0) === 0) {
                    scheduleBlobRevocation(oldestVal);
                }
            }
        }
    }
}

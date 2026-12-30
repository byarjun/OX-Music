import { describe, expect, it } from 'vitest';

import { detectArtworkCropRect, isSmartCropCandidate } from '../src/shared/utils/smart-cover-crop';

function makeImageBuffer(
    width: number,
    height: number,
    painter: (x: number, y: number) => [number, number, number],
): Uint8ClampedArray {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const [r, g, b] = painter(x, y);
            const idx = (y * width + x) * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = 255;
        }
    }
    return data;
}

describe('smart-cover-crop', () => {
    it('targets ytimg.com only and never touches official googleusercontent / local album art', () => {
        expect(isSmartCropCandidate('https://i.ytimg.com/vi/3_g2un5M350/hqdefault.jpg')).toBe(true);
        expect(isSmartCropCandidate('https://img.youtube.com/vi/4NRXx6U8ABQ/hqdefault.jpg')).toBe(
            true,
        );
        expect(
            isSmartCropCandidate('https://lh3.googleusercontent.com/abc123=w544-h544-l90-rj'),
        ).toBe(false);
        expect(isSmartCropCandidate('https://lh3.googleusercontent.com/abc?ref=i.ytimg.com')).toBe(
            false,
        );
        expect(isSmartCropCandidate('https://yt3.ggpht.com/abc=s544-c-k-no')).toBe(false);
        expect(isSmartCropCandidate('data:image/png;base64,abc')).toBe(false);
        expect(isSmartCropCandidate('blob:http://localhost/123')).toBe(false);
        expect(isSmartCropCandidate('ox-media://local/art')).toBe(false);
    });

    it('never crops square dark-bordered album covers like Hyperdrama', () => {
        // Mirrors real 1:1 Hyperdrama artwork: pure black around all four sides, glowing center cross
        const buf = makeImageBuffer(100, 100, (x, y) => {
            if (y < 14 || y >= 86 || x < 20 || x >= 80) return [0, 0, 0];
            return [(x * 7) % 255, (y * 9) % 255, 220];
        });

        expect(detectArtworkCropRect(buf, 100, 100)).toBeNull();
    });

    it('crops exact 4:3 black bars and solid colored pillarbox bars on native 480x360 Topic art', () => {
        // Native 480x360 YouTube Art Track: top/bottom 45px black, left/right 105px maroon
        const buf = makeImageBuffer(480, 360, (x, y) => {
            if (y < 45 || y >= 315) return [0, 0, 0];
            if (x < 105 || x >= 375) return [90, 13, 31];
            return [(x * 7) % 255, (y * 11) % 255, ((x + y) * 5) % 255];
        });

        const rect = detectArtworkCropRect(buf, 480, 360);
        expect(rect).not.toBeNull();
        expect(rect!.x).toBe(105);
        expect(rect!.y).toBe(45);
        expect(rect!.width).toBe(270);
        expect(rect!.height).toBe(270);
    });

    it('trims ONLY the exact 12.5% 4:3 bars on dark music videos without eating dark sky/artwork', () => {
        // Dark ceiling extending down to y=71 inside the real 16:9 frame
        const buf = makeImageBuffer(480, 360, (x, y) => {
            if (y < 71 || y >= 315) return [0, 0, 0];
            return [(x * 13) % 255, (y * 17) % 255, (x * y) % 255];
        });

        const rect = detectArtworkCropRect(buf, 480, 360);
        expect(rect).not.toBeNull();
        expect(rect!.x).toBe(0);
        expect(rect!.width).toBe(480);
        // Exact expected 4:3 bar is 45px, NOT 71!
        expect(rect!.y).toBe(45);
        expect(rect!.height).toBe(270);
    });

    it('crops solid symmetric sidebars on 16:9 maxresdefault Topic art tracks', () => {
        const buf = makeImageBuffer(128, 72, (x, y) => {
            if (x < 28 || x >= 100) return [52, 60, 48];
            return [(x * 9) % 255, (y * 13) % 255, ((x + y) * 7) % 255];
        });

        const rect = detectArtworkCropRect(buf, 128, 72);
        expect(rect).not.toBeNull();
        expect(rect!.x).toBe(28);
        expect(rect!.width).toBe(72);
        expect(rect!.y).toBe(0);
        expect(rect!.height).toBe(72);
    });

    it('leaves normal old 4:3 videos with no black bars untouched', () => {
        const buf = makeImageBuffer(480, 360, (x, y) => [
            (x * 7) % 255,
            (y * 11) % 255,
            ((x + y) * 3) % 255,
        ]);

        expect(detectArtworkCropRect(buf, 480, 360)).toBeNull();
    });
});

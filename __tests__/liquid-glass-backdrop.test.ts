import { describe, expect, it } from 'vitest';

import {
    computeLiquidGlassDisplacementField,
    computeLiquidGlassParams,
} from '../src/renderer/layouts/default-layout/liquid-glass-math';

describe('liquid-glass-math', () => {
    it('scales refraction, subtle backdrop softening, and prism dispersion monotonically', () => {
        const low = computeLiquidGlassParams(-15, true, 80);
        const mid = computeLiquidGlassParams(65, true, 80);
        const high = computeLiquidGlassParams(130, true, 80);

        expect(low.scaleG).toBeLessThan(mid.scaleG);
        expect(mid.scaleG).toBeLessThan(high.scaleG);
        expect(Number(low.blurStdDev)).toBeLessThan(Number(high.blurStdDev));
        expect(low.dispersionPx).toBe(0);
        expect(high.dispersionPx).toBeLessThanOrEqual(4);
        expect(mid.scaleR).toBeGreaterThan(mid.scaleG);
        expect(mid.scaleG).toBeGreaterThan(mid.scaleB);
        expect(low.bezelPx).toBeLessThan(high.bezelPx);
        expect(mid.tintBg).toContain('rgb(10 12 18 /');
    });

    it('uses neutral white glass tint in light mode', () => {
        const light = computeLiquidGlassParams(65, false, 80);
        expect(light.tintBg).toContain('rgb(255 255 255 /');
    });

    it('keeps 20px rounded-bar interior neutral (128,128) and bends rim inward symmetrically', () => {
        const field = computeLiquidGlassDisplacementField(200, 80, 20, 22);
        const sample = (x: number, y: number) => {
            const i = (y * field.width + x) * 4;
            return [field.data[i], field.data[i + 1], field.data[i + 2], field.data[i + 3]];
        };

        // Flat center stays neutral (zero warp)
        expect(sample(100, 40)).toEqual([128, 128, 128, 255]);

        // Top and bottom bevel bend inward symmetrically
        const top = sample(100, 2);
        const bottom = sample(100, 77);
        expect(top[1]).toBeGreaterThan(128);
        expect(bottom[1]).toBeLessThan(128);
        expect(top[0]).toBe(128);

        // Left and right straight edges bend inward symmetrically
        const left = sample(2, 40);
        const leftMirror = sample(2, 39);
        const right = sample(197, 40);
        expect(left[0]).toBeGreaterThan(128);
        expect(right[0]).toBeLessThan(128);
        expect(left[1] - 128).toBe(128 - leftMirror[1]);
        expect(Math.abs(left[1] - 128)).toBeLessThanOrEqual(2);
    });
});

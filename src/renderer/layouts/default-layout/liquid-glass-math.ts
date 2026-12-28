export interface LiquidGlassDisplacementField {
    data: Uint8ClampedArray;
    height: number;
    width: number;
}

export interface LiquidGlassParams {
    bezelPx: number;
    blurStdDev: string;
    brightness: string;
    dispersionPx: number;
    edgeHighlight: string;
    saturation: string;
    scaleB: number;
    scaleG: number;
    scaleR: number;
    sheenOpacity: string;
    tintBg: string;
}

const DEFAULT_AMOUNT = 65;

/**
 * Generates a 1:1 sRGB rounded-rectangle displacement map with a smoothstep convex bevel.
 * Flat interior pixels stay exactly (128, 128, 128); outer edges bend background content
 * smoothly inward without kinks or vertical barcode stretching.
 */
export function computeLiquidGlassDisplacementField(
    width: number,
    height: number,
    radius: number,
    bezel: number,
): LiquidGlassDisplacementField {
    const safeW = Math.max(1, Math.round(width));
    const safeH = Math.max(1, Math.round(height));
    const safeR = Math.min(Math.max(1, radius), safeW / 2, safeH / 2);
    const safeBezel = Math.min(Math.max(2, bezel), safeH / 2);

    const data = new Uint8ClampedArray(safeW * safeH * 4);
    const hw = safeW / 2;
    const hh = safeH / 2;
    const innerW = hw - safeR;
    const innerH = hh - safeR;

    for (let y = 0; y < safeH; y += 1) {
        const py = y + 0.5 - hh;
        const ay = Math.abs(py);
        const qy = ay - innerH;
        const sy = py < 0 ? -1 : 1;

        for (let x = 0; x < safeW; x += 1) {
            const idx = (y * safeW + x) * 4;
            const px = x + 0.5 - hw;
            const ax = Math.abs(px);
            const qx = ax - innerW;

            const ox = qx > 0 ? qx : 0;
            const oy = qy > 0 ? qy : 0;
            const outsideLen = Math.hypot(ox, oy);
            const insideDist = Math.min(Math.max(qx, qy), 0);
            const edgeDist = -(outsideLen + insideDist - safeR);

            if (edgeDist >= safeBezel || edgeDist <= -1) {
                data[idx] = 128;
                data[idx + 1] = 128;
                data[idx + 2] = 128;
                data[idx + 3] = 255;
                continue;
            }

            const sx = px < 0 ? -1 : 1;
            let nx = 0;
            let ny = 0;
            if (qx > 0 && qy > 0 && outsideLen > 1e-4) {
                nx = (sx * ox) / outsideLen;
                ny = (sy * oy) / outsideLen;
            } else if (qx > qy) {
                nx = sx;
            } else {
                ny = sy;
            }

            const u = Math.min(1, Math.max(0, edgeDist / safeBezel));
            const c1 = 1 - u;
            const mag = c1 * c1 * (3 - 2 * c1);

            // Negative outward normal samples inward so content wraps smoothly around the rim.
            data[idx] = Math.min(255, Math.max(0, Math.round(128 - nx * mag * 127)));
            data[idx + 1] = Math.min(255, Math.max(0, Math.round(128 - ny * mag * 127)));
            data[idx + 2] = 128;
            data[idx + 3] = 255;
        }
    }

    return {
        data,
        height: safeH,
        width: safeW,
    };
}

/**
 * Computes smooth, artifact-free liquid glass parameters for the normal 20px rounded bar.
 * Mild internal backdrop softening eliminates rainbow barcode streaks on small text
 * while keeping rich curved rim refraction and subtle prism edges.
 */
export function computeLiquidGlassParams(
    amount: number,
    isDark: boolean,
    heightPx = 80,
): LiquidGlassParams {
    const clamped = Math.min(100, Math.max(0, Number.isFinite(amount) ? amount : DEFAULT_AMOUNT));
    const t = clamped / 100;
    const safeH = Math.max(24, heightPx);

    const scaleG = Math.round(14 + t * 44);
    const dispersionPx = Math.round(t * 4);

    return {
        bezelPx: Math.round(safeH * (0.24 + t * 0.16)),
        blurStdDev: (0.8 + t * 0.7).toFixed(2),
        brightness: (isDark ? 1.04 + t * 0.05 : 1.01 + t * 0.03).toFixed(2),
        dispersionPx,
        edgeHighlight: (0.22 + t * 0.42).toFixed(2),
        saturation: (1.16 + t * 0.3).toFixed(2),
        scaleB: Math.max(0, scaleG - dispersionPx),
        scaleG,
        scaleR: scaleG + dispersionPx,
        sheenOpacity: (0.08 + t * 0.14).toFixed(2),
        tintBg: isDark
            ? `rgb(10 12 18 / ${(0.14 + t * 0.1).toFixed(2)})`
            : `rgb(255 255 255 / ${(0.18 + t * 0.14).toFixed(2)})`,
    };
}
